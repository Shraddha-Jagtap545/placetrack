import { NotFoundError } from '../domain/errors';
import { StudentProfile } from '../domain/types';
import { StudentRepository } from '../repositories/interfaces';

export class StudentService {
  constructor(private readonly students: StudentRepository) {}

  saveProfile(userId: string, input: { cgpa: number; branch: string; gradYear: number }): Promise<StudentProfile> {
    return this.students.upsert({ userId, cgpa: input.cgpa, branch: input.branch.trim(), gradYear: input.gradYear });
  }

  async getProfile(userId: string): Promise<StudentProfile> {
    const profile = await this.students.findByUserId(userId);
    if (!profile) throw new NotFoundError('You have not created a student profile yet');
    return profile;
  }
}
