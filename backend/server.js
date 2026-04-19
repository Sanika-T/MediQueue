require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const Appointment = require('./models/Appointment');
const Feedback = require('./models/Feedback');

const app = express();
const server = http.createServer(app);

// Initialize Socket.io with CORS
const io = new Server(server, {
    cors: { 
        origin: "http://localhost:5173",
        methods: ["GET", "POST", "PUT"]
    } 
});

app.use(cors());
app.use(express.json());

// Database Connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("✅ Connected to Multi-Tenant MediQueue DB"))
    .catch(err => console.error("❌ MongoDB Connection Error:", err));

// --- API ROUTES ---

/**
 * 1. GET: Fetch active appointments
 * Filters by hospital and department, excludes completed patients.
 * Sorts by priorityScore (2 for high, 1 for normal) then queue order.
 */
app.get('/api/appointments', async (req, res) => {
    try {
        const { hospital, department } = req.query;
        let filter = { status: { $ne: 'completed' } };
        
        if (hospital) filter.hospitalName = hospital;
        if (department) filter.department = department;

        const apps = await Appointment.find(filter)
            .sort({ priorityScore: -1, queueNumber: 1 }); 
            
        res.json(apps);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * 2. POST: Book appointment
 * Calculates daily queue number and assigns numeric priority score for sorting.
 */
app.post('/api/book', async (req, res) => {
    try {
        const { patientName, reason, hospitalName, department, priority } = req.body;

        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        // Find highest number for this specific hospital/dept today to increment token
        const lastPatient = await Appointment.findOne({
            hospitalName,
            department,
            createdAt: { $gte: startOfToday }
        }).sort({ queueNumber: -1 });

        const nextQueueNumber = lastPatient ? lastPatient.queueNumber + 1 : 1;

        // Assign numeric weight: Emergency (high) = 2, Normal = 1
        const priorityRank = priority === 'high' ? 2 : 1;

        const newApp = new Appointment({ 
            patientName,
            reason,
            hospitalName,
            department,
            queueNumber: nextQueueNumber,
            priority: priority || 'normal', 
            priorityScore: priorityRank, 
            status: 'waiting'
        });
        
        await newApp.save();
        io.emit('updateQueue'); // Trigger real-time refresh on all clients
        res.status(201).json(newApp);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

/**
 * 3. PUT: Complete appointment
 * Marks a patient as served so they leave the live queue.
 */
app.put('/api/complete/:id', async (req, res) => {
    try {
        const updatedApp = await Appointment.findByIdAndUpdate(
            req.params.id, 
            { status: 'completed' },
            { new: true }
        );
        
        if (!updatedApp) return res.status(404).json({ message: "Not found" });

        io.emit('updateQueue'); // Refresh list for all users
        res.json({ message: "Patient served successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

/**
 * 4. POST: Doctor Login (Temporary Demo Logic)
 * Maps specific credentials to hospital names.
 */
app.post('/api/doctor/login', async (req, res) => {
    const { email, password } = req.body;

    // Hardcoded demo credentials
    const doctorCredentials = {
        "citydoctor@gmail.com": { pass: "city123", hospital: "City General Hospital" },
        "apollodoctor@gmail.com": { pass: "apollo123", hospital: "Apollo Health" },
        "lifelinedoctor@gmail.com": { pass: "lifeline123", hospital: "Lifeline Clinic" },
        "pimpridoctor@gmail.com": { pass: "pimpri123", hospital: "Pimpri Medical Center" }
    };

    const doc = doctorCredentials[email.toLowerCase()];

    if (doc && doc.pass === password) {
        res.json({ 
            success: true, 
            doctor: { 
                email, 
                hospital: doc.hospital 
            } 
        });
    } else {
        res.status(401).json({ 
            success: false, 
            message: "Invalid Medical ID or Password" 
        });
    }
});

/**
 * 5. POST: Submit feedback
 * Records patient experience for hospital ranking.
 */
app.post('/api/feedback', async (req, res) => {
    try {
        const newFeedback = new Feedback(req.body);
        await newFeedback.save();
        res.status(201).json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

/**
 * 6. GET: Hospital Ratings
 * Aggregates average star ratings and sorts Top 3 for the Leaderboard.
 */
app.get('/api/ratings', async (req, res) => {
    try {
        const ratings = await Feedback.aggregate([
            { $group: { 
                _id: "$hospitalName", 
                avgRating: { $avg: "$rating" }, 
                totalReviews: { $sum: 1 } 
            }},
            // Tie-breaker logic: rating first, then volume of reviews
            { $sort: { avgRating: -1, totalReviews: -1 } }, 
            { $limit: 3 }
        ]);
        res.json(ratings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`🚀 Multi-Tenant Server running on http://localhost:${PORT}`);
});