const User = require('../models/UserModel');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const emailService = require('../uti/emailService');

const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

const validatePassword = (password) => {
    return password.length >= 8;
};

const validateUserData = (data, isUpdate = false) => {
    const errors = [];

    if (!isUpdate) {
        if (!data.name || data.name.length < 2) {
            errors.push('Name must be at least 2 characters long');
        }

        if (!data.email || !validateEmail(data.email)) {
            errors.push('Valid email is required');
        }

        if (!data.password || !validatePassword(data.password)) {
            errors.push('Password must be at least 8 characters long');
        }
    } else {
        if (data.name && data.name.length < 2) {
            errors.push('Name must be at least 2 characters long');
        }

        if (data.email && !validateEmail(data.email)) {
            errors.push('Valid email is required');
        }
    }

    const validRoles = ['student', 'supervisor', 'admin'];
    if (data.role && !validRoles.includes(data.role)) {
        errors.push(`Role must be one of: ${validRoles.join(', ')}`);
    }

    return errors;
};

exports.create = async (req, res) => {
    try {
        const { name, email, password, role, university } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields: name, email, password'
            });
        }

        const validationErrors = validateUserData({ name, email, password, role });
        if (validationErrors.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: validationErrors
            });
        }

        const existingUser = await User.findByEmail(email);
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'User with this email already exists'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        // Create user
        const result = await User.create({
            name: name.trim(),
            email: email.toLowerCase().trim(),
            password: hashedPassword,
            role,
            university
        });

        // Generate verification token
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        // Save token to database
        await User.updateVerificationToken(result.id, verificationToken, tokenExpires);

        // Send verification email
        await emailService.sendVerificationEmail(email, name, verificationToken);

        res.status(201).json({
            success: true,
            data: { id: result.id },
            message: 'User created successfully. Please check your email to verify your account.'
        });
    } catch (error) {
        console.error('Create user error:', error);

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'User with this email already exists'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};


exports.verifyEmail = async (req, res) => {
    try {
        const { token } = req.query;

        if (!token) {
            return res.status(400).json({
                success: false,
                message: 'Verification token is required'
            });
        }

        // Find user by token
        const user = await User.findByVerificationToken(token);

        if (!user) {
            return res.status(400).json({
                success: false,
                message: 'Invalid or expired verification token'
            });
        }

        // Verify email
        await User.verifyEmail(user.id);

        // Send welcome email
        await emailService.sendWelcomeEmail(user.email, user.name);

        res.json({
            success: true,
            message: 'Email verified successfully! You can now log in.'
        });
    } catch (error) {
        console.error('Verify email error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.resendVerification = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Email is required'
            });
        }

        const user = await User.findByEmail(email);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (user.is_verified) {
            return res.status(400).json({
                success: false,
                message: 'Email is already verified'
            }};


        exports.getAll = async (req, res) => {
            try {
                const { page = 1, limit = 10, role } = req.query;

                const parsedPage = Math.max(1, parseInt(page, 10) || 1);
                const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

                let users;
                let totalCount;

                if (role) {
                    users = await User.findByRole(role, parsedPage, parsedLimit);
                    totalCount = await User.getCountByRole(role);
                } else {
                    users = await User.getAll(parsedPage, parsedLimit);
                    totalCount = await User.getCount();
                }

                res.json({
                    success: true,
                    data: users,
                    pagination: {
                        page: parsedPage,
                        limit: parsedLimit,
                        total: totalCount,
                        pages: Math.ceil(totalCount / parsedLimit)
                    }
                });
            } catch (error) {
                console.error('Get all users error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error',
                    details: error.message
                });
            }
        };

        exports.create = async (req, res) => {
            try {
                const { name, email, password, role, university } = req.body;

                if (!name || !email || !password) {
                    return res.status(400).json({
                        success: false,
                        message: 'Missing required fields: name, email, password'
                    });
                }

                const validationErrors = validateUserData({ name, email, password, role });
                if (validationErrors.length > 0) {
                    return res.status(400).json({
                        success: false,
                        message: 'Validation failed',
                        errors: validationErrors
                    });
                }

                const existingUser = await User.findByEmail(email);
                if (existingUser) {
                    return res.status(409).json({
                        success: false,
                        message: 'User with this email already exists'
                    });
                }

                const hashedPassword = await bcrypt.hash(password, 12);

                const result = await User.create({
                    name: name.trim(),
                    email: email.toLowerCase().trim(),
                    password: hashedPassword,
                    role,
                    university
                });

                res.status(201).json({
                    success: true,
                    data: { id: result.id },
                    message: 'User created successfully'
                });
            } catch (error) {
                console.error('Create user error:', error);

                if (error.code === 'ER_DUP_ENTRY') {
                    return res.status(409).json({
                        success: false,
                        message: 'User with this email already exists'
                    });
                }

                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };

        exports.getById = async (req, res) => {
            try {
                const { id } = req.params;
                const user = await User.findById(id);

                if (!user) {
                    return res.status(404).json({
                        success: false,
                        message: 'User not found'
                    });
                }

                const { password, ...safeUser } = user;
                res.json({
                    success: true,
                    data: safeUser
                });
            } catch (error) {
                console.error('Get user by ID error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };

        exports.getByEmail = async (req, res) => {
            try {
                const { email } = req.params;
                const user = await User.findByEmail(email);

                if (!user) {
                    return res.status(404).json({
                        success: false,
                        message: 'User not found'
                    });
                }

                const { password, ...safeUser } = user;
                res.json({
                    success: true,
                    data: safeUser
                });
            } catch (error) {
                console.error('Get user by email error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };

        exports.login = async (req, res) => {
            try {
                const { email, password } = req.body;

                if (!email || !password) {
                    return res.status(400).json({
                        success: false,
                        message: 'Email and password are required'
                    });
                }
                const user = await User.findByEmail(email.toLowerCase().trim());
                if (!user) {
                    return res.status(401).json({
                        success: false,
                        message: 'Invalid credentials'
                    });
                }
                const isMatch = await bcrypt.compare(password, user.password);
                if (!isMatch) {
                    return res.status(401).json({
                        success: false,
                        message: 'Invalid credentials'
                    });
                }
                // Generate JWT token
                const token = jwt.sign(
                    {
                        id: user.id,
                        email: user.email,
                        role: user.role
                    },
                    process.env.JWT_SECRET,
                    { expiresIn: '24h' }
                );

                const { password: _, ...safeUser } = user;

                res.json({
                    success: true,
                    message: 'Login successful',
                    data: {
                        user: safeUser,
                        token: token
                    }
                });
            } catch (error) {
                console.error('Login error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };




        exports.update = async (req, res) => {
            try {
                const { id } = req.params;
                const { name, email, university } = req.body;

                const validationErrors = validateUserData({ name, email, university }, true);
                if (validationErrors.length > 0) {
                    return res.status(400).json({
                        success: false,
                        message: 'Validation failed',
                        errors: validationErrors
                    });
                }

                if (email) {
                    const existingUser = await User.findByEmail(email);
                    if (existingUser && existingUser.id !== parseInt(id)) {
                        return res.status(409).json({
                            success: false,
                            message: 'Email already in use by another user'
                        });
                    }
                }

                const result = await User.update(id, {
                    name: name?.trim(),
                    email: email?.toLowerCase().trim(),
                    university
                });

                if (result.affectedRows === 0) {
                    return res.status(404).json({
                        success: false,
                        message: 'User not found'
                    });
                }

                res.json({
                    success: true,
                    message: 'User updated successfully'
                });
            } catch (error) {
                console.error('Update user error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };

        exports.updatePassword = async (req, res) => {
            try {
                const { id } = req.params;
                const { currentPassword, newPassword } = req.body;

                if (!currentPassword || !newPassword) {
                    return res.status(400).json({
                        success: false,
                        message: 'Current password and new password are required'
                    });
                }

                if (!validatePassword(newPassword)) {
                    return res.status(400).json({
                        success: false,
                        message: 'New password must be at least 8 characters long'
                    });
                }

                const user = await User.findById(id);
                if (!user) {
                    return res.status(404).json({
                        success: false,
                        message: 'User not found'
                    });
                }

                const isMatch = await bcrypt.compare(currentPassword, user.password);
                if (!isMatch) {
                    return res.status(401).json({
                        success: false,
                        message: 'Current password is incorrect'
                    });
                }

                const hashedPassword = await bcrypt.hash(newPassword, 12);
                const result = await User.updatePassword(id, hashedPassword);

                res.json({
                    success: true,
                    message: 'Password updated successfully'
                });
            } catch (error) {
                console.error('Update password error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };

        exports.delete = async (req, res) => {
            try {
                const { id } = req.params;
                const result = await User.delete(id);

                if (result.affectedRows === 0) {
                    return res.status(404).json({
                        success: false,
                        message: 'User not found'
                    });
                }

                res.json({
                    success: true,
                    message: 'User deleted successfully'
                });
            } catch (error) {
                console.error('Delete user error:', error);
                res.status(500).json({
                    success: false,
                    message: 'Internal server error'
                });
            }
        };