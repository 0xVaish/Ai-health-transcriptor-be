import { Injectable, Logger, HttpException, HttpStatus } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ConfigService } from "@nestjs/config";
import { firstValueFrom } from "rxjs";
import * as FormData from "form-data";
import * as fs from "fs";
import * as path from "path";
import { createClient } from "@deepgram/sdk";
import { GoogleGenerativeAI } from "@google/generative-ai";

export interface TranscriptionResult {
  transcriptionId: string;
  fullTranscript: string;
  language: string;
  confidence: number;
  durationSeconds?: number;
  speakerData?: any;
  utterances?: any;
  processingTime?: number;
  audioFilePath?: string;
}

export interface PrescriptionResult {
  diagnosis: string;
  medications: any[];
  tests: any[];
  dietaryAdvice?: string;
  lifestyleModifications?: string;
  instructions: string;
  followUp: string;
  notes?: string;
  summary: string;
  rawPrescription: string;
}

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly deepgram: any;
  private readonly genAI: GoogleGenerativeAI;

  constructor(
    private readonly httpService: HttpService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {
    const deepgramApiKey = this.configService.get<string>("DEEPGRAM_API_KEY");
    if (!deepgramApiKey) {
      throw new Error("DEEPGRAM_API_KEY is required");
    }
    this.deepgram = createClient(deepgramApiKey);

    // Initialize Gemini AI
    const geminiApiKey = this.configService.get<string>("GEMINI_API_KEY");
    if (!geminiApiKey) {
      this.logger.warn(
        "GEMINI_API_KEY not found - prescription generation will use basic templates"
      );
    }
    this.genAI = new GoogleGenerativeAI(geminiApiKey || "");

    // Ensure uploads directory exists
    const uploadsDir = this.configService.get<string>(
      "UPLOAD_DIR",
      "./uploads"
    );
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
  }

  async transcribeAudio(
    appointmentId: string,
    audioFile: any,
    language: string = "multi",
    enableDiarization: boolean = true
  ): Promise<TranscriptionResult> {
    try {
      this.logger.log(
        `Starting transcription for appointment: ${appointmentId}`
      );
      const startTime = Date.now();

      // Save audio file for download
      const uploadsDir = this.configService.get<string>(
        "UPLOAD_DIR",
        "./uploads"
      );
      const audioFileName = `${appointmentId}_${Date.now()}.${this.getFileExtension(audioFile.mimetype)}`;
      const audioFilePath = path.join(uploadsDir, audioFileName);

      fs.writeFileSync(audioFilePath, audioFile.buffer);
      this.logger.log(`Audio file saved: ${audioFilePath}`);

      // Prepare Deepgram options for multilingual support (Hindi + English)
      const options = {
        model: "nova-3", // Required for proper multilingual support
        language: language,
        smart_format: true,
        diarize: enableDiarization,
        punctuate: true,
        utterances: true,
        paragraphs: true,
      };

      this.logger.log(
        `Transcribing with Deepgram - Model: ${options.model}, Language: ${language}, Diarization: ${enableDiarization}`
      );
      this.logger.log(
        `Audio file size: ${audioFile.buffer.length} bytes, MIME type: ${audioFile.mimetype}`
      );

      // Call Deepgram API
      const { result, error } =
        await this.deepgram.listen.prerecorded.transcribeFile(
          audioFile.buffer,
          options
        );

      if (error) {
        this.logger.error(
          "Deepgram transcription error:",
          JSON.stringify(error, null, 2)
        );
        throw new Error(
          `Deepgram API error: ${error.message || JSON.stringify(error)}`
        );
      }

      if (!result) {
        this.logger.error("No transcription result received from Deepgram");
        throw new Error("No transcription result received from Deepgram");
      }

      // Log the full result for debugging
      this.logger.log(
        "Deepgram result structure:",
        JSON.stringify({
          hasResults: !!result.results,
          hasChannels: !!result.results?.channels,
          channelCount: result.results?.channels?.length || 0,
          hasMetadata: !!result.metadata,
          hasUtterances: !!result.results?.utterances,
          utteranceCount: result.results?.utterances?.length || 0,
        })
      );

      const processingTime = Date.now() - startTime;

      // Extract transcription data with detailed logging
      const channels = result.results?.channels?.[0];
      const alternatives = channels?.alternatives?.[0];
      const fullTranscript = alternatives?.transcript || "";
      const confidence = alternatives?.confidence || 0;
      const durationSeconds = result.metadata?.duration || 0;
      const utterances = result.results?.utterances || [];
      const speakerData = this.extractSpeakerData(utterances);

      this.logger.log(
        `Transcription extracted - Length: ${fullTranscript.length}, Confidence: ${confidence}, Duration: ${durationSeconds}s, Speakers: ${speakerData.length}, Utterances: ${utterances.length}`
      );

      if (fullTranscript.length === 0) {
        this.logger.warn("Empty transcript received from Deepgram");
        this.logger.log(
          "Raw Deepgram response:",
          JSON.stringify(result, null, 2)
        );
      }

      // Generate unique transcription ID
      const transcriptionId = `trans_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Save to database
      const transcription = await this.prisma.transcription.create({
        data: {
          transcriptionId,
          audioFileUrl: audioFileName, // Store relative path for download
          fullTranscript,
          language: result.metadata?.detected_language || language,
          confidence,
          durationSeconds,
          speakerData,
          utterances,
          processingTime,
        },
      });

      // Update appointment with transcription
      await this.prisma.appointment.updateMany({
        where: { appointmentId },
        data: { transcriptionId: transcription.id },
      });

      this.logger.log(
        `Transcription completed for appointment: ${appointmentId} in ${processingTime}ms`
      );

      return {
        transcriptionId: transcription.transcriptionId,
        fullTranscript: transcription.fullTranscript,
        language: transcription.language,
        confidence: transcription.confidence,
        durationSeconds: transcription.durationSeconds,
        speakerData: transcription.speakerData,
        utterances: transcription.utterances,
        processingTime: transcription.processingTime,
        audioFilePath: transcription.audioFileUrl,
      };
    } catch (error) {
      this.logger.error(
        `Transcription failed for appointment ${appointmentId}:`,
        error
      );
      throw new HttpException(
        `Transcription failed: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  private getFileExtension(mimeType: string): string {
    const mimeToExt = {
      "audio/mpeg": "mp3",
      "audio/mp3": "mp3",
      "audio/wav": "wav",
      "audio/x-wav": "wav",
      "audio/mp4": "m4a",
      "audio/m4a": "m4a",
      "audio/webm": "webm",
      "audio/ogg": "ogg",
    };
    return mimeToExt[mimeType] || "audio";
  }

  private async generateAIPrescription(
    transcript: string,
    patientHistory?: string,
    symptoms?: string
  ): Promise<any> {
    const modelName = this.configService.get<string>(
      "GENAI_LLM_MODEL",
      "gemini-2.0-flash"
    );
    const model = this.genAI.getGenerativeModel({ model: modelName });

    const prompt = `
You are an experienced medical AI assistant analyzing a doctor-patient consultation transcript. The conversation may contain both English and Hindi (code-switching). Generate a comprehensive medical prescription in JSON format based ONLY on what was actually discussed.

CONSULTATION TRANSCRIPT:
${transcript}

PATIENT HISTORY: ${patientHistory || 'Not provided'}
CURRENT SYMPTOMS: ${symptoms || 'Not provided'}

Analyze the conversation and provide a structured medical prescription with this exact JSON format:

{
  "diagnosis": "Primary diagnosis based on the consultation discussion",
  "medications": [
    {
      "name": "Exact medication name mentioned",
      "dosage": "Dosage and frequency as discussed",
      "duration": "Duration mentioned or 'As advised'",
      "instructions": "Specific instructions given"
    }
  ],
  "tests": [
    {
      "name": "Exact test name mentioned (e.g., CBC, ECG, Vitamin D3, Calcium test)",
      "reason": "Reason for the test as discussed"
    }
  ],
  "instructions": "General care instructions and advice given by doctor",
  "dietary_advice": "Any dietary recommendations mentioned",
  "lifestyle_modifications": "Any lifestyle changes recommended",
  "follow_up": "Follow-up instructions given",
  "summary": "Brief summary of the key points discussed",
  "raw_prescription": "Complete prescription in readable format with all details"
}

CRITICAL GUIDELINES FOR MEDICAL EXTRACTION:
- MEDICATIONS: Extract exact names (e.g., "Paracetamol", "Aspirin"), dosages ("twice daily", "दिन में दो बार"), and timing ("after meals", "खाना खाने के बाद")
- TESTS: Pay special attention to test names in both languages:
  * "CBC test" / "CBC" = Complete Blood Count
  * "Vitamin D3" / "D3" = Vitamin D3 test
  * "Calcium test" / "calcium" = Calcium level test
  * "Blood test" / "blood report" = General blood work
  * "ECG" = Electrocardiogram
- SYMPTOMS: Extract all mentioned symptoms (headache/सरदर्द, fatigue/थकावट, fever/बुखार, dizziness/चक्कर)
- FOLLOW-UP: Extract specific timeframes ("चार दिन बाद" = "in four days", "next week", etc.)
- DOSAGE INSTRUCTIONS: Include timing and meal instructions exactly as mentioned
- Handle Hindi-English code-switching appropriately - translate key medical terms
- If doctor says "test लिख रहा हूं" or "test कराना है", extract the specific tests mentioned after this
- Be very thorough in extracting test recommendations - doctors often mention multiple tests in sequence

EXAMPLE EXTRACTION PATTERNS:
- "CBC test कराना है" → {"name": "Complete Blood Count (CBC)", "reason": "As recommended by doctor"}
- "vitamins के लिए d3 और calcium का test" → [{"name": "Vitamin D3 test", "reason": "Check vitamin deficiency"}, {"name": "Calcium test", "reason": "Check calcium levels"}]
- "paracetamol लेना है दिन में दो बार" → {"name": "Paracetamol", "dosage": "Twice daily", "instructions": "After meals as discussed"}

Respond with valid JSON only, no additional text.
`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    try {
      // Clean the response to extract JSON
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("No valid JSON found in AI response");
      }

      const prescriptionData = JSON.parse(jsonMatch[0]);
      this.logger.log("AI prescription parsed successfully");
      return prescriptionData;
    } catch (parseError) {
      this.logger.error(
        "Failed to parse AI prescription response:",
        parseError
      );
      throw new Error(`AI response parsing failed: ${parseError.message}`);
    }
  }

  private generateEnhancedFallbackPrescription(
    transcript: string,
    patientHistory?: string,
    symptoms?: string
  ): any {
    // Analyze transcript for medical keywords and extract relevant information
    const lowerTranscript = transcript.toLowerCase();

    // Extract mentioned medications
    const medicationKeywords = [
      "tablet",
      "medicine",
      "medication",
      "drug",
      "dose",
      "mg",
      "ml",
      "capsule",
      "syrup",
    ];
    const medications = [];

    // Extract mentioned tests
    const testKeywords = [
      "test",
      "blood test",
      "ecg",
      "x-ray",
      "scan",
      "check",
      "examination",
    ];
    const tests = [];

    // Extract symptoms and conditions
    const symptomKeywords = [
      "pain",
      "fever",
      "headache",
      "chest pain",
      "cough",
      "cold",
      "infection",
    ];
    const foundSymptoms = [];

    // Simple keyword extraction
    medicationKeywords.forEach((keyword) => {
      if (lowerTranscript.includes(keyword)) {
        const sentences = transcript.split(/[.!?]+/);
        sentences.forEach((sentence) => {
          if (sentence.toLowerCase().includes(keyword)) {
            medications.push({
              name: `Medication mentioned: ${sentence.trim()}`,
              dosage: "As prescribed by doctor",
              duration: "As advised",
              instructions: "Follow doctor's instructions",
            });
          }
        });
      }
    });

    testKeywords.forEach((keyword) => {
      if (lowerTranscript.includes(keyword)) {
        const sentences = transcript.split(/[.!?]+/);
        sentences.forEach((sentence) => {
          if (sentence.toLowerCase().includes(keyword)) {
            tests.push({
              name: `Test mentioned: ${sentence.trim()}`,
              reason: "As recommended by doctor",
            });
          }
        });
      }
    });

    symptomKeywords.forEach((keyword) => {
      if (lowerTranscript.includes(keyword)) {
        foundSymptoms.push(keyword);
      }
    });

    // Generate diagnosis based on found symptoms
    let diagnosis = "General consultation completed";
    if (foundSymptoms.length > 0) {
      diagnosis = `Consultation for: ${foundSymptoms.join(", ")}. Please review transcript for detailed diagnosis.`;
    }

    return {
      diagnosis,
      medications: medications.slice(0, 3), // Limit to 3 most relevant
      tests: tests.slice(0, 3), // Limit to 3 most relevant
      instructions:
        "Please follow the doctor's advice as discussed in the consultation. Take medications as prescribed.",
      notes: `Key points from consultation: ${foundSymptoms.length > 0 ? foundSymptoms.join(", ") : "General health discussion"}`,
      dietary_advice: lowerTranscript.includes("diet")
        ? "Follow dietary advice as discussed"
        : "",
      lifestyle_modifications:
        lowerTranscript.includes("exercise") ||
        lowerTranscript.includes("lifestyle")
          ? "Follow lifestyle recommendations as discussed"
          : "",
      follow_up: lowerTranscript.includes("follow")
        ? "Follow-up as recommended in consultation"
        : "Schedule follow-up if needed",
      summary: `Consultation summary: ${foundSymptoms.length > 0 ? `Discussed ${foundSymptoms.join(", ")}` : "General health consultation"}`,
      raw_prescription: `CONSULTATION SUMMARY\n\nTranscript: ${transcript}\n\nPatient History: ${patientHistory || "Not provided"}\n\nSymptoms: ${symptoms || "Not provided"}\n\nNote: This is an AI-assisted summary. Please refer to the full transcript for complete details.`,
    };
  }

  private extractSpeakerData(utterances: any[]): any[] {
    const speakers = new Map();

    utterances.forEach((utterance, index) => {
      const speaker = utterance.speaker || 0;
      if (!speakers.has(speaker)) {
        speakers.set(speaker, {
          speaker,
          segments: [],
          totalWords: 0,
          totalDuration: 0,
        });
      }

      const speakerData = speakers.get(speaker);
      speakerData.segments.push({
        text: utterance.transcript,
        start: utterance.start,
        end: utterance.end,
        confidence: utterance.confidence,
      });
      speakerData.totalWords += utterance.words?.length || 0;
      speakerData.totalDuration += utterance.end - utterance.start || 0;
    });

    return Array.from(speakers.values());
  }

  async generatePrescription(
    appointmentId: string,
    transcript: string,
    patientHistory?: string,
    symptoms?: string
  ): Promise<PrescriptionResult> {
    try {
      this.logger.log(
        `Generating prescription for appointment: ${appointmentId}`
      );

      // Try to generate AI prescription using Gemini
      let prescriptionData;
      try {
        prescriptionData = await this.generateAIPrescription(
          transcript,
          patientHistory,
          symptoms
        );
        this.logger.log("AI prescription generated successfully");
      } catch (error) {
        this.logger.warn(
          "AI prescription generation failed, using enhanced fallback:",
          error.message
        );
        // Enhanced fallback with transcript analysis
        prescriptionData = this.generateEnhancedFallbackPrescription(
          transcript,
          patientHistory,
          symptoms
        );
      }

      // Generate unique prescription ID
      const prescriptionId = `presc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Get appointment details
      const appointment = await this.prisma.appointment.findFirst({
        where: { appointmentId },
        include: { doctor: true, patient: true },
      });

      if (!appointment) {
        throw new HttpException("Appointment not found", HttpStatus.NOT_FOUND);
      }

      // Check if prescription already exists for this appointment
      const existingPrescription = await this.prisma.prescription.findUnique({
        where: { appointmentId: appointment.id },
      });

      let prescription;
      if (existingPrescription) {
        // Update existing prescription
        prescription = await this.prisma.prescription.update({
          where: { appointmentId: appointment.id },
          data: {
            diagnosis: prescriptionData.diagnosis || "Consultation completed",
            medications: prescriptionData.medications || [],
            tests: prescriptionData.tests || [],
            instructions: prescriptionData.instructions || "",
            notes: prescriptionData.notes || "",
            generatedBy: "ai",
            updatedAt: new Date(),
          },
        });
      } else {
        // Create new prescription
        prescription = await this.prisma.prescription.create({
          data: {
            prescriptionId,
            appointmentId: appointment.id,
            doctorId: appointment.doctorId,
            patientId: appointment.patientId,
            diagnosis: prescriptionData.diagnosis || "Consultation completed",
            medications: prescriptionData.medications || [],
            tests: prescriptionData.tests || [],
            instructions: prescriptionData.instructions || "",
            notes: prescriptionData.notes || "",
            generatedBy: "ai",
          },
        });
      }

      this.logger.log(
        `Prescription generated for appointment: ${appointmentId}`
      );

      return {
        diagnosis: prescriptionData.diagnosis || "",
        medications: prescriptionData.medications || [],
        tests: prescriptionData.tests || [],
        dietaryAdvice: prescriptionData.dietary_advice || "",
        lifestyleModifications: prescriptionData.lifestyle_modifications || "",
        instructions: prescriptionData.instructions || "",
        followUp: prescriptionData.follow_up || "",
        notes: prescriptionData.notes || "",
        summary: prescriptionData.summary || "",
        rawPrescription: prescriptionData.raw_prescription || "",
      };
    } catch (error) {
      this.logger.error(
        `Prescription generation failed for appointment ${appointmentId}:`,
        error
      );
      throw new HttpException(
        `Prescription generation failed: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  async processFullConsultation(
    appointmentId: string,
    audioFile: any,
    patientHistory?: string,
    symptoms?: string
  ): Promise<{ message: string; status: string }> {
    try {
      this.logger.log(
        `Processing full consultation for appointment: ${appointmentId}`
      );

      // Immediately set appointment status to IN_PROGRESS
      await this.prisma.appointment.updateMany({
        where: { appointmentId },
        data: {
          status: "IN_PROGRESS",
        },
      });

      this.logger.log(
        `Appointment ${appointmentId} status set to IN_PROGRESS, starting background processing`
      );

      // Process transcription and prescription in background (don't await)
      this.processConsultationInBackground(appointmentId, audioFile, patientHistory, symptoms);

      return {
        message: "Audio uploaded successfully. Processing in background.",
        status: "IN_PROGRESS"
      };
    } catch (error) {
      this.logger.error(
        `Full consultation processing failed for appointment ${appointmentId}:`,
        error
      );
      throw new HttpException(
        `Full consultation processing failed: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  async getTranscriptionByAppointment(
    appointmentId: string
  ): Promise<TranscriptionResult | null> {
    try {
      const appointment = await this.prisma.appointment.findFirst({
        where: { appointmentId },
        include: { transcription: true },
      });

      if (!appointment?.transcription) {
        return null;
      }

      const transcription = appointment.transcription;
      return {
        transcriptionId: transcription.transcriptionId,
        fullTranscript: transcription.fullTranscript,
        language: transcription.language,
        confidence: transcription.confidence,
        durationSeconds: transcription.durationSeconds,
        speakerData: transcription.speakerData,
        utterances: transcription.utterances,
        processingTime: transcription.processingTime,
      };
    } catch (error) {
      this.logger.error(
        `Failed to get transcription for appointment ${appointmentId}:`,
        error
      );
      throw new HttpException(
        `Failed to get transcription: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  async getAudioFile(
    appointmentId: string
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string } | null> {
    try {
      // Get transcription record for the appointment
      const appointment = await this.prisma.appointment.findFirst({
        where: { appointmentId },
        include: { transcription: true },
      });

      if (!appointment?.transcription?.audioFileUrl) {
        return null;
      }

      const uploadsDir = this.configService.get<string>(
        "UPLOAD_DIR",
        "./uploads"
      );
      const audioFilePath = path.join(
        uploadsDir,
        appointment.transcription.audioFileUrl
      );

      if (!fs.existsSync(audioFilePath)) {
        this.logger.warn(`Audio file not found: ${audioFilePath}`);
        return null;
      }

      const buffer = fs.readFileSync(audioFilePath);
      const filename = appointment.transcription.audioFileUrl;
      const extension = path.extname(filename).toLowerCase();

      // Determine MIME type from extension
      const mimeTypes = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".m4a": "audio/mp4",
        ".webm": "audio/webm",
        ".ogg": "audio/ogg",
      };

      const mimeType = mimeTypes[extension] || "audio/octet-stream";

      return { buffer, filename, mimeType };
    } catch (error) {
      this.logger.error(
        `Failed to get audio file for appointment ${appointmentId}:`,
        error
      );
      return null;
    }
  }

  private async processConsultationInBackground(
    appointmentId: string,
    audioFile: any,
    patientHistory?: string,
    symptoms?: string
  ): Promise<void> {
    try {
      this.logger.log(
        `Starting background processing for appointment: ${appointmentId}`
      );

      // First, transcribe the audio
      const transcriptionResult = await this.transcribeAudio(
        appointmentId,
        audioFile,
        "multi", // Use multi-language support
        true // Enable diarization
      );

      this.logger.log(
        `Transcription completed for appointment: ${appointmentId}`
      );

      // Then, generate prescription based on the transcript
      const prescriptionResult = await this.generatePrescription(
        appointmentId,
        transcriptionResult.fullTranscript,
        patientHistory,
        symptoms
      );

      this.logger.log(
        `Prescription generated for appointment: ${appointmentId}`
      );

      // Finally, update appointment status to COMPLETED
      await this.prisma.appointment.updateMany({
        where: { appointmentId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });

      this.logger.log(
        `Background processing completed for appointment: ${appointmentId}`
      );

    } catch (error) {
      this.logger.error(
        `Background processing failed for appointment ${appointmentId}:`,
        error
      );

      // Update appointment status to indicate error
      await this.prisma.appointment.updateMany({
        where: { appointmentId },
        data: {
          status: "SCHEDULED", // Reset to scheduled so it can be retried
        },
      });
    }
  }

  async checkGeminiServiceHealth(): Promise<boolean> {
    try {
      const geminiApiKey = this.configService.get<string>("GEMINI_API_KEY");
      if (!geminiApiKey) {
        return false;
      }

      const modelName = this.configService.get<string>(
        "GENAI_LLM_MODEL",
        "gemini-2.0-flash"
      );
      const model = this.genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(
        'Hello, this is a test. Please respond with "OK".'
      );
      const response = await result.response;
      const text = response.text();

      return text.length > 0;
    } catch (error) {
      this.logger.warn("Gemini service health check failed:", error.message);
      return false;
    }
  }

  async checkDeepgramServiceHealth(): Promise<boolean> {
    try {
      // Test Deepgram connection by making a simple API call
      const testAudio = Buffer.alloc(1024); // Create a small test buffer
      const { result, error } =
        await this.deepgram.listen.prerecorded.transcribeFile(testAudio, {
          model: "nova-3",
          language: "multi",
        });

      // If we get any response (even an error about invalid audio), the service is reachable
      return true;
    } catch (error) {
      this.logger.warn("Deepgram service health check failed:", error.message);
      return false;
    }
  }
}
