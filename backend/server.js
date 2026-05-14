const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// MongoDB connection
mongoose.connect('mongodb://localhost:27017/autobook_pro')
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.log('❌ MongoDB Error:', err));

// ========== MODELS ==========
const UserSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  role: { type: String, enum: ['master', 'super_seller', 'seller'] },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  totalKeys: { type: Number, default: 0 },
  shopName: String,
  phone: String,
  createdAt: { type: Date, default: Date.now }
});

const LicenseSchema = new mongoose.Schema({
  key: { type: String, unique: true },
  sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isUsed: { type: Boolean, default: false },
  usedByEmail: String,
  usedByName: String,
  usedByPhone: String,
  usedAt: Date,
  expiryDate: Date,
  createdAt: { type: Date, default: Date.now }
});

const TicketSchema = new mongoose.Schema({
  licenseKey: String,
  userName: String,
  userEmail: String,
  userPhone: String,
  ticketNumber: String,
  screenshotPath: String,
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const License = mongoose.model('License', LicenseSchema);
const Ticket = mongoose.model('Ticket', TicketSchema);

// Upload setup
const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => {
    cb(null, 'screenshot_' + Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// Auth middleware
const auth = (req, res, next) => {
  const token = req.headers.authorization;
  if (!token) return res.status(401).json({ error: 'Login required' });
  try {
    const decoded = jwt.verify(token.split(' ')[1], process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// ========== API ROUTES ==========

// LOGIN
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.status(400).json({ error: 'User not found' });
  
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: 'Wrong password' });
  
  const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, process.env.JWT_SECRET);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

// MASTER - Create Super Seller
app.post('/api/master/super-seller', auth, async (req, res) => {
  if (req.user.role !== 'master') return res.status(403).json({ error: 'Access denied' });
  
  const { name, email, password, shopName, phone } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  const superSeller = new User({ name, email, password: hashed, role: 'super_seller', parentId: req.user.id, shopName, phone });
  await superSeller.save();
  res.json({ success: true, message: 'Super seller created' });
});

// MASTER - Get all Super Sellers
app.get('/api/master/super-sellers', auth, async (req, res) => {
  if (req.user.role !== 'master') return res.status(403).json({ error: 'Access denied' });
  const superSellers = await User.find({ role: 'super_seller' }).select('-password');
  res.json(superSellers);
});

// MASTER - Get all Sellers
app.get('/api/master/sellers', auth, async (req, res) => {
  if (req.user.role !== 'master') return res.status(403).json({ error: 'Access denied' });
  const sellers = await User.find({ role: 'seller' }).populate('parentId', 'name').select('-password');
  res.json(sellers);
});

// SUPER SELLER - Create Seller
app.post('/api/super-seller/seller', auth, async (req, res) => {
  if (req.user.role !== 'super_seller') return res.status(403).json({ error: 'Access denied' });
  
  const { name, email, password, shopName, phone } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  const seller = new User({ name, email, password: hashed, role: 'seller', parentId: req.user.id, shopName, phone });
  await seller.save();
  res.json({ success: true, message: 'Seller created' });
});

// SUPER SELLER - Get My Sellers
app.get('/api/super-seller/my-sellers', auth, async (req, res) => {
  if (req.user.role !== 'super_seller') return res.status(403).json({ error: 'Access denied' });
  const sellers = await User.find({ parentId: req.user.id, role: 'seller' }).select('-password');
  res.json(sellers);
});

// SELLER - Generate License Keys
app.post('/api/seller/generate-keys', auth, async (req, res) => {
  if (req.user.role !== 'seller') return res.status(403).json({ error: 'Access denied' });
  
  const { count = 1 } = req.body;
  const keys = [];
  
  for (let i = 0; i < count; i++) {
    const key = 'AUTO-' + Date.now() + '-' + Math.random().toString(36).substr(2, 8).toUpperCase();
    const license = new License({ key, sellerId: req.user.id });
    await license.save();
    keys.push(key);
  }
  
  await User.findByIdAndUpdate(req.user.id, { $inc: { totalKeys: count } });
  res.json({ success: true, keys });
});

// SELLER - Get My Keys
app.get('/api/seller/my-keys', auth, async (req, res) => {
  if (req.user.role !== 'seller') return res.status(403).json({ error: 'Access denied' });
  const keys = await License.find({ sellerId: req.user.id }).sort({ createdAt: -1 });
  res.json(keys);
});

// VERIFY LICENSE (for extension)
app.post('/api/license/verify', async (req, res) => {
  const { licenseKey } = req.body;
  const license = await License.findOne({ key: licenseKey });
  
  if (!license) return res.json({ valid: false, error: 'Invalid license key' });
  if (license.isUsed) return res.json({ valid: false, error: 'License already used' });
  
  res.json({ valid: true });
});

// SAVE TICKET with SCREENSHOT
app.post('/api/ticket/save', upload.single('screenshot'), async (req, res) => {
  const { licenseKey, userName, userEmail, userPhone, ticketNumber } = req.body;
  
  await License.findOneAndUpdate({ key: licenseKey }, { 
    isUsed: true, 
    usedByEmail: userEmail, 
    usedByName: userName,
    usedByPhone: userPhone,
    usedAt: new Date() 
  });
  
  const ticket = new Ticket({ licenseKey, userName, userEmail, userPhone, ticketNumber, screenshotPath: req.file ? req.file.path : null });
  await ticket.save();
  
  res.json({ success: true, message: 'Ticket confirmed!' });
});

// DASHBOARD STATS
app.get('/api/dashboard/stats', auth, async (req, res) => {
  const role = req.user.role;
  
  if (role === 'master') {
    const superSellers = await User.find({ role: 'super_seller' });
    const sellers = await User.find({ role: 'seller' });
    const totalLicenses = await License.countDocuments();
    const usedLicenses = await License.countDocuments({ isUsed: true });
    const tickets = await Ticket.countDocuments();
    
    res.json({
      superSellersCount: superSellers.length,
      sellersCount: sellers.length,
      totalLicenses,
      usedLicenses,
      remainingLicenses: totalLicenses - usedLicenses,
      ticketsCount: tickets
    });
  } 
  else if (role === 'super_seller') {
    const mySellers = await User.find({ parentId: req.user.id, role: 'seller' });
    const sellerIds = mySellers.map(s => s._id);
    const licenses = await License.find({ sellerId: { $in: sellerIds } });
    const usedLicenses = licenses.filter(l => l.isUsed).length;
    
    res.json({
      sellersCount: mySellers.length,
      totalLicenses: licenses.length,
      usedLicenses,
      remainingLicenses: licenses.length - usedLicenses
    });
  } 
  else if (role === 'seller') {
    const licenses = await License.find({ sellerId: req.user.id });
    const usedLicenses = licenses.filter(l => l.isUsed).length;
    const user = await User.findById(req.user.id);
    
    res.json({
      totalGenerated: user.totalKeys,
      totalLicenses: licenses.length,
      usedLicenses,
      remainingLicenses: licenses.length - usedLicenses
    });
  }
});

// GET ALL TICKETS
app.get('/api/tickets', auth, async (req, res) => {
  if (req.user.role !== 'master') return res.status(403).json({ error: 'Access denied' });
  const tickets = await Ticket.find().sort({ createdAt: -1 });
  res.json(tickets);
});

// DELETE USER
app.delete('/api/user/:id', auth, async (req, res) => {
  if (req.user.role !== 'master') return res.status(403).json({ error: 'Access denied' });
  await User.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

// CREATE MASTER
async function createMaster() {
  const existing = await User.findOne({ role: 'master' });
  if (!existing) {
    const hashed = await bcrypt.hash('Master@123', 10);
    const master = new User({
      name: 'Master Admin',
      email: 'master@admin.com',
      password: hashed,
      role: 'master'
    });
    await master.save();
    console.log('✅ Master created: master@admin.com / Master@123');
  }
}
createMaster();

app.listen(5000, () => console.log('🚀 Server on http://localhost:5000'));