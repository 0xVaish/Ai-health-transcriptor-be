import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/common/prisma/prisma.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto) {
    // Check if email exists
    const existingEmail = await this.prisma.doctor.findUnique({
      where: { email: registerDto.email },
    });

    if (existingEmail) {
      throw new ConflictException('Email already registered');
    }

    // Check if doctor ID exists
    const existingDoctorId = await this.prisma.doctor.findUnique({
      where: { doctorId: registerDto.doctorId },
    });

    if (existingDoctorId) {
      throw new ConflictException('Doctor ID already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    // Create doctor
    const doctor = await this.prisma.doctor.create({
      data: {
        email: registerDto.email,
        doctorId: registerDto.doctorId,
        fullName: registerDto.fullName,
        hashedPassword,
        specialization: registerDto.specialization,
        phone: registerDto.phone,
        lastLogin: new Date(),
      },
    });

    // Generate JWT
    const token = this.generateToken(doctor.id, doctor.email);

    return {
      accessToken: token,
      user: this.sanitizeDoctor(doctor),
    };
  }

  async login(loginDto: LoginDto) {
    const doctor = await this.validateDoctor(loginDto.email, loginDto.password);

    // Update last login
    await this.prisma.doctor.update({
      where: { id: doctor.id },
      data: { lastLogin: new Date() },
    });

    const token = this.generateToken(doctor.id, doctor.email);

    return {
      accessToken: token,
      user: this.sanitizeDoctor(doctor),
    };
  }

  async validateDoctor(email: string, password: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { email },
    });

    if (!doctor) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, doctor.hashedPassword);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!doctor.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    return doctor;
  }

  async getProfile(userId: number) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: userId },
    });

    if (!doctor) {
      throw new UnauthorizedException('Doctor not found');
    }

    return this.sanitizeDoctor(doctor);
  }

  private generateToken(id: number, email: string): string {
    return this.jwtService.sign({ sub: id, email });
  }

  private sanitizeDoctor(doctor: any) {
    const { hashedPassword, ...sanitized } = doctor;
    return sanitized;
  }
}
