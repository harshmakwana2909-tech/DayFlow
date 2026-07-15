import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema({ name: String, url: String, publicId: String }, { _id: false });

const userSchema = new mongoose.Schema({
  employeeId: { type: String, required: true, unique: true, trim: true, uppercase: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['employee', 'management'], default: 'employee' },
  isVerified: { type: Boolean, default: false },
  verificationToken: { type: String, select: false },
  verificationExpires: { type: Date, select: false },
  phone: { type: String, default: '' },
  address: { type: String, default: '' },
  avatar: { type: String, default: '' },
  department: { type: String, default: '' },
  jobTitle: { type: String, default: '' },
  joiningDate: Date,
  employmentType: { type: String, default: 'Full-time' },
  manager: { type: String, default: '' },
  documents: [documentSchema],
  salary: {
    basic: { type: Number, default: 0 },
    housing: { type: Number, default: 0 },
    transport: { type: Number, default: 0 },
    other: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' }
  }
}, { timestamps: true });

userSchema.set('toJSON', { transform: (_, result) => { delete result.password; delete result.verificationToken; delete result.verificationExpires; return result; } });
export default mongoose.model('User', userSchema);
