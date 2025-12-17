require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const socketIO = require('socket.io');
const morgan = require('morgan');
const db = require('./config/DB');
const { authenticate } = require('./middleware/auth');
const { globalErrorHandler, AppError } = require('./middleware/errorHandler');

const app = express();

// ═══════════════════════════════════════════════════════
// PROCESS ERROR HANDLERS (Must be at the top)
// ═══════════════════════════════════════════════════════

process.on('uncaughtException', (error) => {
    console.error('💥 UNCAUGHT EXCEPTION! Shutting down...');
    console.error('Error:', error.name, error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('💥 UNHANDLED REJECTION! Shutting down...');
    console.error('Reason:', reason);
    console.error('Promise:', promise);
    process.exit(1);
});

// ═══════════════════════════════════════════════════════
// SECURITY & MIDDLEWARE
// ═══════════════════════════════════════════════════════

app.use(cors({
    origin: [
        'http://localhost:3000',     
        'http://localhost:3001', 
        'http://localhost:3002',  
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3002',
        'http://127.0.0.1:5173'
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));


// Request logging middleware
app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    req.requestTime = new Date().toISOString();
    next();
});

// ═══════════════════════════════════════════════════════
// HTTP SERVER & SOCKET.IO SETUP
// ═══════════════════════════════════════════════════════

const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: [
            'http://localhost:3000',
            'http://localhost:3001',
            'http://localhost:5173',
            'http://127.0.0.1:3000',
            'http://127.0.0.1:5173'
        ],
        credentials: true
    }
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('✅ User connected:', socket.id);
    
    // Join conversation room
    socket.on('join_conversation', (conversationId) => {
        socket.join(`conversation_${conversationId}`);
        console.log(`User ${socket.id} joined conversation ${conversationId}`);
    });
    
    // Send message
    socket.on('send_message', async (data) => {
        try {
            const Message = require('./models/MessagesModel');
            const message = await Message.create(data);
            io.to(`conversation_${data.conversation_id}`).emit('new_message', message);
        } catch (error) {
            console.error('Socket message error:', error);
            socket.emit('message_error', { error: error.message });
        }
    });
    
    // Typing indicator
    socket.on('typing', (data) => {
        socket.to(`conversation_${data.conversation_id}`).emit('user_typing', {
            userId: data.userId,
            userName: data.userName
        });
    });
    
    // Stop typing indicator
    socket.on('stop_typing', (data) => {
        socket.to(`conversation_${data.conversation_id}`).emit('user_stop_typing', {
            userId: data.userId
        });
    });
    
    // Disconnect
    socket.on('disconnect', () => {
        console.log('❌ User disconnected:', socket.id);
    });
});

// Make io accessible in routes
app.set('io', io);

// ═══════════════════════════════════════════════════════
// IMPORT ROUTES
// ═══════════════════════════════════════════════════════

const userRoute = require('./routes/userRoute');
const studentRoute = require('./routes/studentRoute');
const supervisorRoute = require('./routes/supervisorRoute');
const projectRoute = require('./routes/projectRoute');
const projectMemberRoute = require('./routes/projectMemberRoute');
const projectFeedbackRoute = require('./routes/projectFeedbackRoute');
const conversationRoute = require('./routes/conversationRoute');
const conversationMemberRoute = require('./routes/conversationMemberRoute');
const messageRoute = require('./routes/messageRoute');

console.log('✅ Routes imported successfully');

// ═══════════════════════════════════════════════════════
// HEALTH CHECK & STATUS ROUTES (Public)
// ═══════════════════════════════════════════════════════

app.get('/', async (req, res) => {
    try {
        const [rows] = await db.execute("SELECT 1");
        res.json({ 
            success: true,
            message: '✅ UniCollab API Server is running!',
            database: 'Connected successfully!',
            timestamp: new Date().toISOString(),
            version: '1.0.0',
            environment: process.env.NODE_ENV || 'development'
        });
    } catch (error) {
        res.status(500).json({ 
            success: false,
            message: 'Database connection failed',
            error: error.message 
        });
    }
});

app.get('/api/status', (req, res) => {
    res.json({
        success: true,
        message: 'UniCollab API is operational',
        endpoints: {
            users: '/api/user',
            students: '/api/student',
            supervisors: '/api/supervisor',
            projects: '/api/project',
            projectMembers: '/api/project-member',
            projectFeedback: '/api/project-feedback',
            conversations: '/api/conversation',
            conversationMembers: '/api/conversation-member',
            messages: '/api/message'
        },
        timestamp: new Date().toISOString()
    });
});

// ═══════════════════════════════════════════════════════
// PUBLIC ROUTES (No Authentication Required)
// ═══════════════════════════════════════════════════════

const UserController = require('./controllers/UserController');

// User registration and login (public)
app.post('/api/user/register', UserController.create);
app.post('/api/user/login', UserController.login);

// ═══════════════════════════════════════════════════════
// PROTECTED ROUTES (Authentication Required)
// ═══════════════════════════════════════════════════════

app.use('/api/user', authenticate, userRoute);
app.use('/api/student', authenticate, studentRoute);
app.use('/api/supervisor', authenticate, supervisorRoute);
app.use('/api/project', authenticate, projectRoute);
app.use('/api/project-member', authenticate, projectMemberRoute);
app.use('/api/project-feedback', authenticate, projectFeedbackRoute);
app.use('/api/conversation', authenticate, conversationRoute);
app.use('/api/conversation-member', authenticate, conversationMemberRoute);
app.use('/api/message', authenticate, messageRoute);

console.log('✅ All routes registered');

// ═══════════════════════════════════════════════════════
// ERROR HANDLING (Must be after all routes)
// ═══════════════════════════════════════════════════════

// Handle 404 - Route not found
app.all('*', (req, res, next) => {
    next(new AppError(`Route ${req.originalUrl} not found`, 404));
});

// Global error handler
app.use(globalErrorHandler);

// ═══════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || 'localhost';

server.listen(PORT, HOST, () => {
    console.log(`
    ═══════════════════════════════════════════════════════
    🚀 UniCollab Server Started Successfully!
    ═══════════════════════════════════════════════════════
    🌐 Server URL:        http://${HOST}:${PORT}
    📝 Environment:       ${process.env.NODE_ENV || 'development'}
    🔌 Socket.IO:         Enabled
    🔐 Authentication:    Enabled (except /register & /login)
    ⏰ Started at:        ${new Date().toISOString()}
    ═══════════════════════════════════════════════════════
    📚 Available Endpoints:
    
    PUBLIC (No Auth):
    ├─ Health Check:      GET  /
    ├─ API Status:        GET  /api/status
    ├─ Register:          POST /api/user/register
    └─ Login:             POST /api/user/login
    
    PROTECTED (Auth Required):
    ├─ Users:             /api/user
    ├─ Students:          /api/student
    ├─ Supervisors:       /api/supervisor
    ├─ Projects:          /api/project
    ├─ Project Members:   /api/project-member
    ├─ Project Feedback:  /api/project-feedback
    ├─ Conversations:     /api/conversation
    ├─ Conv. Members:     /api/conversation-member
    └─ Messages:          /api/message
    ═══════════════════════════════════════════════════════
    `);
});

// ═══════════════════════════════════════════════════════
// GRACEFUL SHUTDOWN HANDLERS
// ═══════════════════════════════════════════════════════

process.on('SIGINT', () => {
    console.log('\n👋 SIGINT received. Shutting down gracefully...');
    server.close(() => {
        console.log('✅ Server closed successfully');
        process.exit(0);
    });
});

process.on('SIGTERM', () => {
    console.log('\n👋 SIGTERM received. Shutting down gracefully...');
    server.close(() => {
        console.log('✅ Server closed successfully');
        process.exit(0);
    });
});

module.exports = app;