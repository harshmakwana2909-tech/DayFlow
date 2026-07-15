import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.id);
    if (!req.user) return res.status(401).json({ message: 'Account no longer exists.' });
    next();
  } catch { res.status(401).json({ message: 'Your session has expired. Please sign in again.' }); }
};
export const managementOnly = (req, res, next) => req.user.role === 'management' ? next() : res.status(403).json({ message: 'Management access required.' });
