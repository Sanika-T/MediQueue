import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import io from "socket.io-client";
import { UserPlus, Clock, CheckCircle, LayoutDashboard, User, Building2, Stethoscope, Lock, LogOut, Users, AlertCircle, Star, MessageSquare, ChevronRight, Trophy, BarChart as BarChartIcon, PieChart as PieChartIcon, Moon, Sun, Download, FileText, Phone } from "lucide-react";

// Recharts Imports for Analytics
import { BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,PieChart,Pie,Cell,Legend,} from "recharts";
import { jsPDF } from "jspdf";

// Connect to your backend
const socket = io("http://localhost:5000");

// Configuration data
const HOSPITALS = [
  "City General Hospital",
  "Apollo Health",
  "Lifeline Clinic",
  "Pimpri Medical Center",
];
const DEPARTMENTS = [
  "General Medicine",
  "Cardiology",
  "Pediatrics",
  "Orthopedics",
  "Dermatology",
];
function App() {
  const [appointments, setAppointments] = useState([]);
  const [ratings, setRatings] = useState([]); // State for hospital ratings
  const [view, setView] = useState("home"); // Views: "home", "patient", "doctor"
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [lastBookedToken, setLastBookedToken] = useState(null);

  // Selection States
  const [selectedHospital, setSelectedHospital] = useState(HOSPITALS[0]);
  const [selectedDept, setSelectedDept] = useState(DEPARTMENTS[0]);

  // Form States
  const [formData, setFormData] = useState({
    patientName: "",
    reason: "",
    priority: "normal",
  });
  const [loginData, setLoginData] = useState({ email: "", password: "" });

  // Feedback States
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackForm, setFeedbackForm] = useState({
    hospitalName: HOSPITALS[0],
    patientName: "",
    rating: 5,
    comment: "",
  });
  // 1. Fetch Queue based on selected hospital and department
  const fetchQueue = useCallback(async () => {
    try {
      const res = await axios.get("http://localhost:5000/api/appointments", {
        params: {
          hospital: selectedHospital, // Key must be 'hospital'
          department: selectedDept, // Key must be 'department'
        },
      });
      setAppointments(res.data);
    } catch (err) {
      console.error("Fetch error:", err);
    }
  }, [selectedHospital, selectedDept]);
  // 2. Fetch Ratings for Home Page
  const fetchRatings = async () => {
    try {
      const res = await axios.get("http://localhost:5000/api/ratings");
      setRatings(res.data);
    } catch (err) {
      console.error("Error fetching ratings:", err);
    }
  };

  useEffect(() => {
    fetchQueue();
    fetchRatings();

    socket.on("updateQueue", fetchQueue);
    return () => socket.off("updateQueue", fetchQueue);
  }, [fetchQueue]); // <--- Ensure this is here!

  // --- LIVE WAIT COUNTDOWN LOGIC ---
  const [ticker, setTicker] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTicker((t) => t + 1), 60000); // Ticks every minute
    return () => clearInterval(timer);
  }, []);

  // PDF Token Generation Logic
  const generatePDFToken = (data) => {
    const doc = new jsPDF();
    doc.setFillColor(16, 185, 129); // Emerald header
    doc.rect(0, 0, 210, 40, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text("MEDIQUEUE DIGITAL TOKEN", 105, 25, { align: "center" });

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.text(`Hospital: ${data.hospitalName}`, 20, 60);
    doc.text(`Department: ${data.department}`, 20, 70);
    doc.text(`Patient Name: ${data.patientName}`, 20, 80);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 90);

    doc.setFontSize(50);
    doc.setTextColor(16, 185, 129);
    doc.text(`#${data.queueNumber}`, 105, 130, { align: "center" });

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text("Please present this token at the clinic reception.", 105, 150, {
      align: "center",
    });

    doc.save(`Token_${data.patientName}_${data.queueNumber}.pdf`);
  };

  const filteredAppointments = (appointments || [])
    .filter((app) =>
      app.patientName?.toLowerCase().includes(searchTerm.toLowerCase()),
    )
    .sort((a, b) => {
      if (a.priority === "high" && b.priority !== "high") return -1;
      if (a.priority !== "high" && b.priority === "high") return 1;
      return a.queueNumber - b.queueNumber;
    });

  // --- ANALYTICS DATA PREPARATION ---
  const priorityData = [
    {
      name: "Normal",
      value: appointments.filter((a) => a.priority === "normal").length,
    },
    {
      name: "Emergency",
      value: appointments.filter((a) => a.priority === "high").length,
    },
  ];

  const hourlyData = Array.from({ length: 24 }, (_, i) => ({
    hour: `${i}:00`,
    count: appointments.filter((a) => new Date(a.createdAt).getHours() === i)
      .length,
  })).filter((h) => h.count > 0);

  // PEAK HOUR LOGIC
  const peakHour =
    hourlyData.length > 0
      ? hourlyData.reduce((prev, current) =>
          prev.count > current.count ? prev : current,
        ).hour
      : "N/A";

  // Actions
  const handleBook = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post("http://localhost:5000/api/book", {
        ...formData,
        hospitalName: selectedHospital,
        department: selectedDept,
      });
      setLastBookedToken(res.data);
      setFormData({ patientName: "", reason: "", priority: "normal" });
      alert("Booking confirmed! You are now in the live queue.");
    } catch (err) {
      alert("Booking failed.",err);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(
        "http://localhost:5000/api/doctor/login",
        loginData,
      );
      if (res.data.success) {
        setIsLoggedIn(true);
        // Automatically switch the view to the doctor's hospital
        setSelectedHospital(res.data.doctor.hospital);
        alert(`Access Granted: ${res.data.doctor.hospital} Portal`);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Invalid Credentials");
    }
  };

  const handleNext = async (id) => {
    try {
      await axios.put(`http://localhost:5000/api/complete/${id}`);
    } catch (err) {
      console.error(err);
    }
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    try {
      await axios.post("http://localhost:5000/api/feedback", feedbackForm);
      setShowFeedbackModal(false);
      fetchRatings();
      alert("Thank you for your feedback!");
    } catch (err) {
      alert("Failed to submit feedback.",err);
    }
  };
 // --- SUB-COMPONENTS ---
  const renderHomePage = () => (
    <div className="space-y-20 pb-20">
      <section className="text-center pt-10 space-y-6 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-4 py-2 rounded-full text-xs font-black tracking-widest uppercase border border-emerald-100 dark:border-emerald-800"><Clock size={14} /> Real-Time Waiting Room</div>
        <h2 className={`text-6xl font-black leading-[1.1] tracking-tight ${darkMode ? "text-white" : "text-slate-900"}`}>Your health shouldn't <br /> <span className="text-emerald-600">wait in a line.</span></h2>
        <p className={`text-lg max-w-2xl mx-auto font-medium ${darkMode ? "text-slate-400" : "text-slate-500"}`}>MediQueue brings transparency to healthcare. Track live hospital queues and book spots remotely.</p>
        <div className="flex justify-center gap-4 pt-4">
          <button onClick={() => setView("patient")} className="bg-emerald-600 text-white px-8 py-4 rounded-2xl font-bold shadow-xl shadow-emerald-100 dark:shadow-none hover:bg-emerald-700 transition-all flex items-center gap-2">Get Started <ChevronRight size={20} /></button>
          <button onClick={() => setShowFeedbackModal(true)} className={`${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white text-slate-700 border-slate-200"} border px-8 py-4 rounded-2xl font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center gap-2`}>Rate a Hospital <Star size={20} className="text-yellow-400" /></button>
        </div>
      </section>

      <section className="space-y-8">
        <div className="flex items-center justify-between">
          <h3 className={`text-2xl font-bold flex items-center gap-3 ${darkMode ? "text-slate-100" : "text-slate-800"}`}><Trophy className="text-amber-500" /> Top Rated Hospitals</h3>
          <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">Live Leaderboard</span>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {ratings.length === 0 ? <p className="text-slate-400 italic col-span-3 text-center py-10 border-2 border-dashed border-slate-200 rounded-3xl">No ratings available yet.</p> : 
            ratings.map((stats, index) => {
              const rankStyles = [{bg:"bg-yellow-100", text:"text-yellow-700", border:"border-yellow-200"}, {bg:"bg-slate-100", text:"text-slate-600", border:"border-slate-200"}, {bg:"bg-orange-100", text:"text-orange-800", border:"border-orange-300"}];
              const cur = rankStyles[index] || rankStyles[1];
              return (
                <div key={stats._id} className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} p-8 rounded-[2.5rem] border shadow-sm hover:shadow-md transition-all group relative overflow-hidden`}>
                  <div className={`absolute top-6 right-6 ${cur.bg} ${cur.text} ${cur.border} border px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1`}><Star size={10} fill="currentColor" /> Rank #{index + 1}</div>
                  <h4 className={`font-bold text-lg pr-16 ${darkMode ? "text-slate-100" : "text-slate-800"}`}>{stats._id}</h4>
                  <div className="flex items-center gap-3 mt-4">
                    <div className="flex text-yellow-400">{[...Array(5)].map((_, i) => <Star key={i} size={16} fill={i < Math.round(stats.avgRating) ? "currentColor" : "none"} />)}</div>
                    <span className={`text-xl font-black ${darkMode ? "text-slate-200" : "text-slate-800"}`}>{stats.avgRating.toFixed(1)}</span>
                  </div>
                  <div className="mt-6 border-t border-slate-50 pt-4 flex items-center gap-2"><MessageSquare size={14} className="text-slate-400" /><span className="text-xs font-bold text-slate-500 uppercase tracking-tighter">{stats.totalReviews} Reviews</span></div>
                </div>
              );
            })
          }
        </div>
      </section>

     <section className="bg-slate-900 rounded-[3rem] p-12 text-white grid md:grid-cols-3 gap-12 relative overflow-hidden">
        {[
          { icon: <Users size={24} />, title: "Multi-Tenant", desc: "Unified access for major hospitals across the region." },
          { icon: <AlertCircle size={24} />, title: "Smart Triage", desc: "Emergency cases automatically jump to the top of the queue." },
          { icon: <MessageSquare size={24} />, title: "Live Feedback", desc: "Real-time ratings system to ensure clinical quality." }
        ].map((f, i) => (
          <div key={i} className="space-y-4 relative z-10">
            <div className="bg-emerald-500/20 p-3 rounded-2xl w-fit text-emerald-400">{f.icon}</div>
            <h5 className="text-xl font-bold">{f.title}</h5>
            <p className="text-slate-400 text-sm leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-col md:flex-row items-center justify-center gap-4 py-10 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
          <Phone size={16} className="text-emerald-600" />
          <span>Need assistance?</span>
        </div>
        <div className="hidden md:block h-1 w-1 rounded-full bg-slate-300" />
        <a href="tel:8888888888" className="text-emerald-600 dark:text-emerald-400 font-black text-lg hover:underline transition-all">Call +91 88888 88888</a>
        <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-400">(24/7 Support)</span>
      </div>
    </div>
  );

  return (
  <div className={`min-h-screen font-sans transition-colors duration-300 ${darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"}`}>
    <nav className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border-b px-8 py-4 shadow-sm flex justify-between items-center sticky top-0 z-20`}>
      <div className="flex items-center gap-3 cursor-pointer" onClick={() => setView("home")}>
        <div className="bg-emerald-600 p-2 rounded-lg shadow-md"><Stethoscope className="text-white" size={22} /></div>
        <div><h1 className="text-xl font-bold leading-none">MediQueue</h1><p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest mt-1">Smart Healthcare</p></div>
      </div>
      <div className="flex items-center gap-4">
        <button onClick={() => setDarkMode(!darkMode)} className={`p-2 rounded-xl transition-all ${darkMode ? "bg-slate-800 text-yellow-400" : "bg-slate-100 text-slate-600"}`}>{darkMode ? <Sun size={20} /> : <Moon size={20} />}</button>
        <div className={`flex p-1 rounded-lg ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}>
          {[
            { id: "home", label: "HOME" },
            { id: "patient", label: "PATIENTS", action: () => setIsLoggedIn(false) },
            { id: "doctor", label: "DOCTORS" }
          ].map((btn) => (
            <button key={btn.id} onClick={() => { setView(btn.id); btn.action?.(); }} className={`px-4 py-2 rounded-md text-[10px] font-black uppercase transition-all ${view === btn.id ? (darkMode ? "bg-slate-700 text-emerald-400" : "bg-white text-emerald-600 shadow-sm") : (darkMode ? "text-slate-400 hover:text-slate-200" : "text-slate-600 hover:text-slate-900")}`}>{btn.label}</button>
          ))}
        </div>
        {isLoggedIn && <button onClick={() => setIsLoggedIn(false)} className="p-2 text-slate-400 hover:text-red-500 transition-colors"><LogOut size={20} /></button>}
      </div>
    </nav>
    <main className="max-w-7xl mx-auto p-8">
      {view === "home" ? renderHomePage() : (
        <>
          <div className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border rounded-2xl p-4 mb-8 flex flex-wrap md:flex-nowrap gap-4 items-center shadow-sm`}>
            {[
              { val: selectedHospital, setter: setSelectedHospital, items: HOSPITALS, icon: <Building2 className="absolute left-4 top-3.5 text-slate-400" size={18} /> },
              { val: selectedDept, setter: setSelectedDept, items: DEPARTMENTS, icon: <LayoutDashboard className="absolute left-4 top-3.5 text-slate-400" size={18} /> }
            ].map((sel, idx) => (
              <div key={idx} className="flex-1 relative">
                {sel.icon}
                <select className={`w-full pl-11 pr-4 py-3 bg-transparent outline-none text-sm font-medium ${darkMode ? "text-white" : "text-slate-700"}`} value={sel.val} onChange={(e) => { sel.setter(e.target.value); setSearchTerm(""); }} disabled={isLoggedIn}>
                  {sel.items.map(i => <option key={i} value={i} className={darkMode ? "bg-slate-900" : "bg-white"}>{i}</option>)}
                </select>
              </div>
            ))}
          </div>

            <div className="grid lg:grid-cols-12 gap-8">
              {/* Left Column: Token & Registration */}
              <div className="lg:col-span-4 space-y-6">
                {/* MEDIUM SIZED PDF TOKEN DOWNLOADER */}
                {lastBookedToken && (
                  <div className="bg-emerald-600 text-white p-5 rounded-[2rem] shadow-lg animate-in zoom-in duration-300">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-bold text-sm flex items-center gap-2">
                        <FileText size={16} /> Token #
                        {lastBookedToken.queueNumber}
                      </h4>
                      <button
                        onClick={() => setLastBookedToken(null)}
                        className="text-emerald-200 hover:text-white"
                      >
                        ✕
                      </button>
                    </div>
                    <button
                      onClick={() => generatePDFToken(lastBookedToken)}
                      className="w-full bg-white text-emerald-600 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all"
                    >
                      <Download size={14} /> Download Slip
                    </button>
                  </div>
                )}

                <div
                  className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border p-8 rounded-3xl shadow-sm`}
                >
                  <h2
                    className={`text-xl font-bold mb-6 ${darkMode ? "text-white" : "text-slate-800"}`}
                  >
                    {view === "doctor" ? "Clinical Login" : "Registration"}
                  </h2>
                  {view === "doctor" && !isLoggedIn ? (
                    <form onSubmit={handleLogin} className="space-y-4">
                      <input
                        type="email"
                        placeholder="Medical ID"
                        required
                        className={`w-full p-3 rounded-xl border outline-none text-sm ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200"}`}
                        onChange={(e) =>
                          setLoginData({ ...loginData, email: e.target.value })
                        }
                      />
                      <input
                        type="password"
                        placeholder="Password"
                        required
                        className={`w-full p-3 rounded-xl border outline-none text-sm ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200"}`}
                        onChange={(e) =>
                          setLoginData({
                            ...loginData,
                            password: e.target.value,
                          })
                        }
                      />
                      <button className="w-full bg-slate-900 dark:bg-emerald-600 text-white font-bold py-3.5 rounded-xl shadow-md active:scale-95 transition-all">
                        Secure Login
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleBook} className="space-y-4">
                      <input
                        type="text"
                        placeholder="Patient Name"
                        required
                        className={`w-full p-3 rounded-xl border outline-none text-sm ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50"}`}
                        value={formData.patientName}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            patientName: e.target.value,
                          })
                        }
                      />
                      <textarea
                        placeholder="Condition"
                        required
                        className={`w-full p-3 rounded-xl border outline-none h-28 resize-none text-sm ${darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50"}`}
                        value={formData.reason}
                        onChange={(e) =>
                          setFormData({ ...formData, reason: e.target.value })
                        }
                      />
                      <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-100 dark:border-red-900/30">
                        <input
                          type="checkbox"
                          id="priority"
                          className="w-5 h-5 accent-red-600 cursor-pointer"
                          checked={formData.priority === "high"}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              priority: e.target.checked ? "high" : "normal",
                            })
                          }
                        />
                        <label
                          htmlFor="priority"
                          className="text-[11px] font-black text-red-700 dark:text-red-400 uppercase tracking-tight cursor-pointer"
                        >
                          Emergency Case
                        </label>
                      </div>
                      <button className="w-full bg-emerald-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-emerald-700 transition-all active:scale-95">
                        Confirm Booking
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Right Column: Live Board, Analytics & Waiting List */}
              <div className="lg:col-span-8 space-y-6">
                {/* LIVE BOARD CARD - CORRECTED COLORS */}
                <div
                  className={`p-10 rounded-[2.5rem] shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8 border transition-all duration-500 
            ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-100"}`}
                >
                  <div className="relative z-10 text-center md:text-left">
                    <span
                      className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${darkMode ? "bg-slate-800 text-slate-400 border-slate-700" : "bg-slate-100 text-slate-500 border-slate-200"}`}
                    >
                      Live Status
                    </span>
                    <h3
                      className={`text-8xl font-black tracking-tighter mt-4 ${darkMode ? "text-white" : "text-slate-900"}`}
                    >
                      {appointments.length > 0
                        ? `#${appointments[0].queueNumber}`
                        : "--"}
                    </h3>
                    <div className="flex items-center gap-3 mt-4 justify-center md:justify-start">
                      <p
                        className={`font-bold text-sm tracking-widest uppercase ${darkMode ? "text-slate-300" : "text-slate-700"}`}
                      >
                        {appointments.length > 0
                          ? appointments[0].patientName
                          : "Waiting..."}
                      </p>
                      {appointments[0]?.priority === "high" && (
                        <span className="bg-red-600 text-white text-[9px] font-black px-2.5 py-1 rounded shadow-sm animate-pulse">
                          EMERGENCY
                        </span>
                      )}
                    </div>
                  </div>
                  {/* LIVE COUNTDOWN DISPLAY */}
                  <div
                    className={`relative z-10 p-8 rounded-3xl w-full md:w-64 text-center border ${darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-100"}`}
                  >
                    <Clock
                      size={32}
                      className="mx-auto mb-2 text-emerald-500"
                    />
                    <p
                      className={`text-[10px] font-bold uppercase tracking-widest ${darkMode ? "text-slate-500" : "text-slate-400"}`}
                    >
                      Wait Countdown
                    </p>
                    <p
                      className={`text-2xl font-bold mt-1 ${darkMode ? "text-white" : "text-slate-900"}`}
                    >
                      {appointments.length > 1
                        ? `${(appointments.length - 1) * 15} MIN`
                        : "READY"}
                    </p>
                  </div>
                  {/* Subtle Background Glow */}
                  <div
                    className={`absolute -right-20 -top-20 w-80 h-80 rounded-full blur-[100px] ${appointments[0]?.priority === "high" ? "bg-red-500/10" : "bg-emerald-500/10"}`}
                  ></div>
                </div>

                {/* DOCTOR ANALYTICS SECTION */}
                {isLoggedIn && (
                  <div className="grid md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <div
                      className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border p-6 rounded-[2rem] shadow-sm`}
                    >
                      <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                        <PieChartIcon size={14} className="text-emerald-500" />{" "}
                        Case Mix
                      </h5>
                      <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={priorityData}
                              innerRadius={50}
                              outerRadius={70}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              <Cell fill="#10b981" />
                              <Cell fill="#ef4444" />
                            </Pie>
                            <Tooltip />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div
                      className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border p-6 rounded-[2rem] shadow-sm`}
                    >
                      <div className="flex justify-between items-center mb-6">
                        <h5 className="text-xs font-black text-slate-400 uppercase flex items-center gap-2">
                          <BarChartIcon
                            size={14}
                            className="text-emerald-500"
                          />{" "}
                          Hourly Load
                        </h5>
                        <span className="text-[10px] font-bold bg-amber-500/10 text-amber-500 px-2 py-1 rounded-lg">
                          PEAK: {peakHour}
                        </span>
                      </div>
                      <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={hourlyData}>
                            <XAxis dataKey="hour" hide />
                            <Tooltip
                              cursor={{
                                fill: darkMode ? "#1e293b" : "#f8fafc",
                              }}
                            />
                            <Bar
                              dataKey="count"
                              fill="#334155"
                              radius={[4, 4, 0, 0]}
                              barSize={20}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                )}

                {/* WAITING LIST CARD */}
                <div
                  className={`${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"} border rounded-[2rem] shadow-sm overflow-hidden`}
                >
                  <div className="px-6 py-5 border-b dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                    <h4
                      className={`font-bold text-sm flex items-center gap-2 ${darkMode ? "text-slate-200" : "text-slate-700"}`}
                    >
                      <Users size={16} /> Live Waiting List
                    </h4>
                    <span className="text-xs font-black text-slate-500 uppercase">
                      {appointments.length} Total
                    </span>
                  </div>
                  <div className="p-4 border-b bg-white dark:bg-slate-900 dark:border-slate-800">
                    <input
                      type="text"
                      placeholder="Search patient..."
                      className={`w-full pl-4 pr-3 py-2 border rounded-xl outline-none text-sm transition-all ${darkMode ? "bg-slate-800 border-slate-700 text-white focus:border-emerald-500" : "bg-slate-50 border-slate-200 focus:border-emerald-400"}`}
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <div className="divide-y dark:divide-slate-800">
                    {filteredAppointments.length === 0 ? (
                      <div className="py-20 text-center text-slate-400 italic text-sm">
                        No patients found.
                      </div>
                    ) : (
                      filteredAppointments.map((app, index) => (
                        <div
                          key={app._id}
                          className={`px-6 py-5 flex justify-between items-center transition-colors 
                    ${app.priority === "high" ? "bg-red-50/40 dark:bg-red-900/10" : index === 0 && !searchTerm ? "bg-emerald-50/30 dark:bg-emerald-900/10" : "hover:bg-slate-50/50 dark:hover:bg-slate-800/50"}`}
                        >
                          <div className="flex items-center gap-5">
                            <div
                              className={`h-12 w-12 rounded-xl flex items-center justify-center font-black text-lg ${app.priority === "high" ? "bg-red-600 text-white shadow-lg" : index === 0 && !searchTerm ? "bg-emerald-600 text-white shadow-lg" : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}
                            >
                              {app.queueNumber}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p
                                  className={`font-bold ${darkMode ? "text-slate-200" : "text-slate-700"}`}
                                >
                                  {app.patientName}
                                </p>
                                {app.priority === "high" && (
                                  <span className="text-[8px] font-black bg-red-600 text-white px-1.5 py-0.5 rounded tracking-widest">
                                    EMERGENCY
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 font-bold uppercase">
                                {app.reason}
                              </p>
                            </div>
                          </div>
                          {isLoggedIn && index === 0 && !searchTerm && (
                            <button
                              onClick={() => handleNext(app._id)}
                              className="bg-slate-900 dark:bg-emerald-600 text-white px-6 py-2.5 rounded-xl font-bold text-xs shadow-lg active:scale-95 transition-all"
                            >
                              COMPLETE & NEXT
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>

     {/* FEEDBACK MODAL */}
  {showFeedbackModal && (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <form onSubmit={submitFeedback} className="bg-white w-full max-w-md p-8 rounded-[2.5rem] shadow-2xl space-y-6">
        <h2 className="text-2xl font-bold text-slate-800">Rate your experience</h2>
        <div className="space-y-4">
          <select className="w-full p-4 rounded-2xl border border-slate-200 outline-none" onChange={e => setFeedbackForm({...feedbackForm, hospitalName: e.target.value})}>
            {HOSPITALS.map(h => <option key={h} value={h}>{h}</option>)}
          </select>
          <input type="text" placeholder="Your Name" required className="w-full p-4 rounded-2xl border border-slate-200 outline-none" value={feedbackForm.patientName} onChange={e => setFeedbackForm({...feedbackForm, patientName: e.target.value})} />
          <div className="flex justify-between items-center bg-slate-50 p-4 rounded-2xl">
            {[1, 2, 3, 4, 5].map(s => <Star key={s} size={28} className="cursor-pointer transition-transform active:scale-90" fill={s <= feedbackForm.rating ? "#FBBF24" : "none"} color={s <= feedbackForm.rating ? "#FBBF24" : "#CBD5E1"} onClick={() => setFeedbackForm({...feedbackForm, rating: s})} />)}
          </div>
          <textarea placeholder="Comment" className="w-full p-4 rounded-2xl border border-slate-200 h-24 outline-none resize-none" value={feedbackForm.comment} onChange={e => setFeedbackForm({...feedbackForm, comment: e.target.value})} />
        </div>
        <div className="flex gap-4">
          <button type="button" onClick={() => setShowFeedbackModal(false)} className="flex-1 py-4 font-bold text-slate-400">Cancel</button>
          <button type="submit" className="flex-1 py-4 bg-emerald-600 text-white rounded-2xl font-bold shadow-lg">Submit</button>
        </div>
      </form>
    </div>
  )}
</div>);
}

export default App;