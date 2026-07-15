import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import User from './models/User.js';
import Attendance from './models/Attendance.js';
import Leave from './models/Leave.js';
import { protect, managementOnly } from './middleware/auth.js';
import { sendVerificationEmail } from './utils/email.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
app.use(cors({ origin: process.env.CLIENT_URL?.split(',') || 'http://localhost:5173' }));
app.use(express.json());
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const sign = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const today = () => new Date().toISOString().slice(0, 10);
const uploadToCloudinary = (file, folder) => new Promise((resolve, reject) => {
  if (!process.env.CLOUDINARY_CLOUD_NAME) return reject(new Error('Cloudinary is not configured.'));
  const stream = cloudinary.uploader.upload_stream({ folder, resource_type: 'auto' }, (error, result) => error ? reject(error) : resolve(result));
  stream.end(file.buffer);
});

app.get('/api/health', (_, res) => res.json({ status: 'ok' }));
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, employeeId, email, password } = req.body;
    if (!name || !employeeId || !email || !password) return res.status(400).json({ message: 'Please complete every field.' });
    if (password.length < 8) return res.status(400).json({ message: 'Password must contain at least 8 characters.' });
    const exists = await User.findOne({ $or: [{ email: email.toLowerCase() }, { employeeId: employeeId.toUpperCase() }] });
    if (exists) return res.status(409).json({ message: 'An account already uses this email or employee ID.' });
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const user = await User.create({ name, employeeId, email, password: await bcrypt.hash(password, 12), verificationToken, verificationExpires: Date.now() + 86400000 });
    try { await sendVerificationEmail(user, verificationToken); } catch (error) { console.error('Email error:', error.message); }
    res.status(201).json({ message: 'Account created. Check your inbox to verify your email.' });
  } catch (error) { res.status(500).json({ message: error.message || 'Could not create your account.' }); }
});
app.get('/api/auth/verify-email', async (req, res) => {
  const user = await User.findOne({ verificationToken: req.query.token, verificationExpires: { $gt: Date.now() } }).select('+verificationToken +verificationExpires');
  if (!user) return res.status(400).json({ message: 'This verification link is invalid or has expired.' });
  user.isVerified = true; user.verificationToken = undefined; user.verificationExpires = undefined; await user.save();
  res.json({ message: 'Email verified. You can now sign in.' });
});
app.post('/api/auth/login', async (req, res) => {
  const user = await User.findOne({ email: req.body.email?.toLowerCase() }).select('+password');
  if (!user || !(await bcrypt.compare(req.body.password || '', user.password))) return res.status(401).json({ message: 'Email or password is incorrect.' });
  if (!user.isVerified) return res.status(403).json({ message: 'Please verify your email before signing in.' });
  res.json({ token: sign(user), user: user.toJSON() });
});
app.get('/api/auth/me', protect, (req, res) => res.json(req.user));

app.get('/api/dashboard', protect, async (req, res) => {
  const isManagement = req.user.role === 'management';
  if (!isManagement) {
    const [recentLeaves, attendance] = await Promise.all([Leave.find({ employee: req.user._id }).sort('-createdAt').limit(4), Attendance.find({ employee: req.user._id }).sort('-date').limit(7)]);
    return res.json({ attendance, recentLeaves, todayAttendance: attendance.find(a => a.date === today()) || null });
  }
  const [employees, pendingLeaves, recentAttendance] = await Promise.all([User.countDocuments({ role: 'employee' }), Leave.find({ status: 'Pending' }).populate('employee', 'name employeeId avatar').sort('-createdAt').limit(6), Attendance.find().populate('employee', 'name employeeId avatar').sort('-date').limit(8)]);
  res.json({ employees, pendingLeaves, recentAttendance });
});

app.get('/api/employees', protect, managementOnly, async (req, res) => res.json(await User.find({ role: 'employee' }).sort('name')));
app.get('/api/employees/:id', protect, async (req, res) => {
  const own = req.user._id.toString() === req.params.id;
  if (!own && req.user.role !== 'management') return res.status(403).json({ message: 'Not allowed.' });
  const user = await User.findById(req.params.id); if (!user) return res.status(404).json({ message: 'Employee not found.' }); res.json(user);
});
app.patch('/api/employees/:id', protect, async (req, res) => {
  const own = req.user._id.toString() === req.params.id;
  if (!own && req.user.role !== 'management') return res.status(403).json({ message: 'Not allowed.' });
  const allowed = req.user.role === 'management' ? ['name','employeeId','phone','address','department','jobTitle','joiningDate','employmentType','manager','salary'] : ['phone','address'];
  const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
  const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }); res.json(user);
});
app.post('/api/employees/:id/upload', protect, upload.single('file'), async (req, res) => {
  const own = req.user._id.toString() === req.params.id;
  if (!own && req.user.role !== 'management') return res.status(403).json({ message: 'Not allowed.' });
  if (!req.file) return res.status(400).json({ message: 'Select a file first.' });
  try { const asset = await uploadToCloudinary(req.file, 'dayflow'); const user = await User.findById(req.params.id); if (req.body.kind === 'avatar') user.avatar = asset.secure_url; else user.documents.push({ name: req.file.originalname, url: asset.secure_url, publicId: asset.public_id }); await user.save(); res.json(user); } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/attendance', protect, async (req, res) => {
  const query = req.user.role === 'management' ? (req.query.employee ? { employee: req.query.employee } : {}) : { employee: req.user._id };
  res.json(await Attendance.find(query).populate('employee', 'name employeeId avatar').sort('-date').limit(60));
});
app.post('/api/attendance/check-in', protect, async (req, res) => {
  const record = await Attendance.findOneAndUpdate({ employee: req.user._id, date: today() }, { $setOnInsert: { employee: req.user._id, date: today(), checkIn: new Date(), status: 'Present' } }, { upsert: true, new: true });
  res.json(record);
});
app.post('/api/attendance/check-out', protect, async (req, res) => {
  const record = await Attendance.findOneAndUpdate({ employee: req.user._id, date: today() }, { checkOut: new Date() }, { new: true });
  if (!record) return res.status(400).json({ message: 'Check in before checking out.' }); res.json(record);
});
app.patch('/api/attendance/:id', protect, managementOnly, async (req, res) => res.json(await Attendance.findByIdAndUpdate(req.params.id, { status: req.body.status, note: req.body.note }, { new: true })));

app.get('/api/leaves', protect, async (req, res) => { const query = req.user.role === 'management' ? {} : { employee: req.user._id }; res.json(await Leave.find(query).populate('employee', 'name employeeId avatar department').populate('reviewedBy','name').sort('-createdAt')); });
app.post('/api/leaves', protect, async (req, res) => { const { type, startDate, endDate, remarks } = req.body; if (!type || !startDate || !endDate) return res.status(400).json({ message: 'Leave type and dates are required.' }); if (endDate < startDate) return res.status(400).json({ message: 'End date must be after start date.' }); res.status(201).json(await Leave.create({ employee: req.user._id, type, startDate, endDate, remarks })); });
app.patch('/api/leaves/:id/review', protect, managementOnly, async (req, res) => { const leave = await Leave.findByIdAndUpdate(req.params.id, { status: req.body.status, comment: req.body.comment || '', reviewedBy: req.user._id }, { new: true }).populate('employee','name employeeId'); if (!leave) return res.status(404).json({ message: 'Leave request not found.' }); res.json(leave); });

app.use((error, _, res, __) => { console.error(error); res.status(500).json({ message: 'Something went wrong.' }); });
mongoose.connect(process.env.MONGODB_URI).then(() => app.listen(process.env.PORT || 5000, () => console.log(`Dayflow API running on ${process.env.PORT || 5000}`))).catch(error => { console.error('MongoDB connection failed:', error.message); process.exit(1); });
