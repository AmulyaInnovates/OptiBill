const User = require("../models/User");
const { generateToken } = require("../utils/generateToken");

const ensureDbConnected = (res) => {
  if (User.db.readyState === 1) return true;
  res.status(503).json({
    message: "Database is not connected. Please check backend MongoDB configuration.",
  });
  return false;
};

const register = async (req, res, next) => {
  try {
    if (!ensureDbConnected(res)) return;

    const { name, email, password, businessName, phone, address, gstin, defaultTaxRate, defaultNote } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const user = await User.create({
      name,
      email,
      password,
      businessName,
      phone,
      address,
      gstin: gstin || null,
      defaultTaxRate: Number.isFinite(Number(defaultTaxRate)) ? Number(defaultTaxRate) : 0,
      defaultNote: String(defaultNote || "").trim(),
    });

    const token = generateToken(user._id);

    res.status(201).json({
      message: "Account created successfully",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessName: user.businessName,
        phone: user.phone,
        address: user.address,
        gstin: user.gstin,
        defaultTaxRate: user.defaultTaxRate ?? 0,
        defaultNote: user.defaultNote || "",
      },
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    if (!ensureDbConnected(res)) return;

    const { email, password } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).select("+password");
    if (!user) {
      return res.status(404).json({ message: "No account found with this email" });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessName: user.businessName,
        phone: user.phone,
        address: user.address,
        gstin: user.gstin,
        defaultTaxRate: user.defaultTaxRate ?? 0,
        defaultNote: user.defaultNote || "",
      },
    });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = req.user;
    res.status(200).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessName: user.businessName,
        phone: user.phone,
        address: user.address,
        gstin: user.gstin,
        defaultTaxRate: user.defaultTaxRate ?? 0,
        defaultNote: user.defaultNote || "",
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateMe = async (req, res, next) => {
  try {
    if (!ensureDbConnected(res)) return;

    const user = req.user;
    const { phone, address, gstin, defaultTaxRate, defaultNote } = req.body;

    user.phone = String(phone || "").trim();
    user.address = String(address || "").trim();
    user.gstin = gstin ? String(gstin).trim().toUpperCase() : null;
    user.defaultTaxRate = Number(defaultTaxRate);
    user.defaultNote = String(defaultNote || "").trim();

    await user.save();

    res.status(200).json({
      message: "Business profile updated successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessName: user.businessName,
        phone: user.phone,
        address: user.address,
        gstin: user.gstin,
        defaultTaxRate: user.defaultTaxRate ?? 0,
        defaultNote: user.defaultNote || "",
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, getMe, updateMe };
