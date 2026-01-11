import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Truck, MapPin, FileText, Trash2, Plus, AlertCircle, 
  CheckCircle2, Navigation, Printer, Home, Camera, 
  Map as MapIcon, List, Save, Loader2, Sparkles, 
  MessageSquare, X, RotateCcw, ArrowRight, Upload
} from 'lucide-react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, onSnapshot, query, deleteDoc, writeBatch } from 'firebase/firestore';

// --- Firebase Configuration ---
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'vic-routing-pro-v1';

const apiKey = ""; // Gemini API key
const googleMapsApiKey = ""; // [중요] 여기에 본인의 구글 지도 API 키를 입력하세요.

const App = () => {
  const [user, setUser] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [homeSuburb, setHomeSuburb] = useState("");
  const [viewMode, setViewMode] = useState('list');
  
  const [routeInsight, setRouteInsight] = useState("");
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [isInsightOpen, setIsInsightOpen] = useState(false);
  const [activeDraft, setActiveDraft] = useState(null);
  const [selectedMapGroup, setSelectedMapGroup] = useState(null);

  // --- Auth & Data Sync ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const settingsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'location');
    getDoc(settingsRef).then(snap => { 
      if (snap.exists()) {
        const data = snap.data();
        setHomeSuburb(data.homeSuburb ? String(data.homeSuburb) : ""); 
      }
    });
    
    const jobsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'jobs');
    const unsubscribeJobs = onSnapshot(query(jobsRef), (snapshot) => {
      const loadedJobs = snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          jobNo: String(data.jobNo || ""),
          wotNo: String(data.wotNo || ""),
          company: String(data.company || ""),
          suburb: String(data.suburb || "")
        };
      });
      setJobs(loadedJobs || []);
    }, (err) => console.error("Firestore Error:", err));
    
    return () => unsubscribeJobs();
  }, [user]);

  const saveHomeSuburb = async (value) => {
    const safeValue = String(value || "");
    setHomeSuburb(safeValue);
    if (!user) return;
    try {
      const settingsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'location');
      await setDoc(settingsRef, { homeSuburb: safeValue }, { merge: true });
    } catch (err) {
      console.error("Failed to save home suburb:", err);
    }
  };

  // --- Victoria Regional Coordinates ---
  const suburbDataMap = {
    "Box Hill North": { lat: -37.8028, lng: 145.1278 },
    "Box Hill": { lat: -37.8174, lng: 145.1238 },
    "Blackburn": { lat: -37.8202, lng: 145.1528 },
    "Doncaster": { lat: -37.7853, lng: 145.1264 },
    "Balwyn": { lat: -37.8105, lng: 145.0805 },
    "Burwood": { lat: -37.8480, lng: 145.1140 },
    "Mitcham": { lat: -37.8150, lng: 145.1950 },
    "Camberwell": { lat: -37.8240, lng: 145.0590 },
    "Vermont": { lat: -37.8390, lng: 145.2010 },
    "Ringwood": { lat: -37.8153, lng: 145.2274 },
    "Glen Waverley": { lat: -37.8780, lng: 145.1640 },
    "Melbourne CBD": { lat: -37.8136, lng: 144.9631 },
    "Preston": { lat: -37.7430, lng: 144.9980 },
    "Clayton": { lat: -37.9250, lng: 145.1200 },
    "Reservoir": { lat: -37.7170, lng: 145.0060 },
    "St Albans": { lat: -37.7450, lng: 144.8010 },
    "Bundoora": { lat: -37.7020, lng: 145.0560 },
    "Footscray": { lat: -37.7990, lng: 144.9010 },
    "Epping": { lat: -37.6530, lng: 145.0230 },
    "Sunshine": { lat: -37.7830, lng: 144.8330 },
    "Dandenong": { lat: -37.9875, lng: 145.2148 },
    "Point Cook": { lat: -37.8930, lng: 144.7400 },
    "Werribee": { lat: -37.9042, lng: 144.6627 },
    "Frankston": { lat: -38.1430, lng: 145.1270 },
    "Geelong": { lat: -38.1499, lng: 144.3617 },
    "Sorrento": { lat: -38.3414, lng: 144.7420 },
    "Mornington": { lat: -38.2215, lng: 145.0400 },
    "Rosebud": { lat: -38.3582, lng: 144.9042 },
    "Springvale": { lat: -37.9570, lng: 145.1550 },
    "Noble Park": { lat: -37.9680, lng: 145.1760 }
  };

  const getDeterministicCoord = (str) => {
    const s = String(str || "Unknown");
    let hash = 0;
    for (let i = 0; i < s.length; i++) hash = s.charCodeAt(i) + ((hash << 5) - hash);
    const lat = -37.8136 + (Math.sin(hash) * 0.4); 
    const lng = 144.9631 + (Math.cos(hash) * 0.4);
    return { lat, lng };
  };

  const getSuburbInfo = (suburb) => {
    const cleanSuburb = String(suburb || "Unknown")
      .replace(/[0-9]/g, '')
      .replace(/(Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Circuit|Cct|Way|Place|Pl|Close|Cl|Square|Sq)$/i, '')
      .trim();
    const key = Object.keys(suburbDataMap).find(s => s.toLowerCase() === cleanSuburb.toLowerCase());
    const data = suburbDataMap[key] || getDeterministicCoord(cleanSuburb);
    
    // Scale for FallbackMap
    const x = ((data.lng - 144.3) / (145.5 - 144.3)) * 100;
    const y = ((data.lat - (-37.5)) / ((-38.4) - (-37.5))) * 100;

    return { 
      ...data, 
      x: Math.max(5, Math.min(95, isNaN(x) ? 50 : x)),
      y: Math.max(5, Math.min(95, isNaN(y) ? 50 : y)) 
    };
  };

  const calculateRealDistance = (p1, p2) => {
    if (!p1 || !p2) return 0;
    const R = 6371;
    const dLat = (p2.lat - p1.lat) * Math.PI / 180;
    const dLng = (p2.lng - p1.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(p1.lat * Math.PI / 180) * Math.cos(p2.lat * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const processedGroups = useMemo(() => {
    if (!jobs || jobs.length === 0) return [];
    const suburbGroups = {};
    jobs.forEach(job => {
      const subName = String(job.suburb || "Unknown").trim();
      if (!suburbGroups[subName]) {
        suburbGroups[subName] = { suburb: subName, center: getSuburbInfo(subName), items: [] };
      }
      suburbGroups[subName].items.push(job);
    });

    const unvisited = Object.values(suburbGroups);
    const routeClusters = [];
    const warehouse = getSuburbInfo("Box Hill North");
    const home = homeSuburb ? getSuburbInfo(homeSuburb) : null;
    let currentPos = warehouse;

    if (unvisited.length > 0) {
      let bestStartIdx = 0;
      let minStartScore = Infinity;
      for (let i = 0; i < unvisited.length; i++) {
        const dist = calculateRealDistance(warehouse, unvisited[i].center);
        const count = unvisited[i].items.length;
        const score = dist - (count * 2.5);
        if (score < minStartScore) { minStartScore = score; bestStartIdx = i; }
      }
      const first = unvisited.splice(bestStartIdx, 1)[0];
      routeClusters.push(first);
      currentPos = first.center;
    }

    while (unvisited.length > 0) {
      let bestIdx = 0;
      let minDistance = Infinity;
      for (let i = 0; i < unvisited.length; i++) {
        const dist = calculateRealDistance(currentPos, unvisited[i].center);
        let score = dist;
        if (home && unvisited.length === 1) { 
           const distToHome = calculateRealDistance(unvisited[i].center, home);
           score = dist + (distToHome * 0.1); 
        }
        if (score < minDistance) { minDistance = score; bestIdx = i; }
      }
      const next = unvisited.splice(bestIdx, 1)[0];
      routeClusters.push(next);
      currentPos = next.center;
    }

    let lastCoords = warehouse;
    return routeClusters.map((cluster, i) => {
      const dist = calculateRealDistance(lastCoords, cluster.center);
      lastCoords = cluster.center;
      return { ...cluster, groupId: `Group-${i}`, stopOrder: i + 1, distanceFromPrev: dist };
    });
  }, [jobs, homeSuburb]);

  // --- API Handlers ---
  const fetchGemini = async (payload, retries = 5, delay = 1000) => {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, { 
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`API Error`);
      return res.json();
    } catch (error) {
      if (retries > 0) { await new Promise(r => setTimeout(r, delay)); return fetchGemini(payload, retries - 1, delay * 2); }
      throw error;
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !user) return;
    setIsProcessing(true);
    setUploadStatus("데이터 분석 중...");
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Data = reader.result.split(',')[1];
        const systemInstruction = `당신은 호주 물류 전문가입니다. 다음 규칙에 따라 파일 내용을 분석하세요.
        필요한 필드: jobNo, wotNo, company, suburb (중요: Sorrento, Clayton과 같은 SUBURB 이름만 추출하세요. 도로명이나 번지는 제외하세요.)
        반드시 JSON 배열 형식으로만 응답하세요.`;

        const payload = {
          contents: [{ parts: [{ text: `이미지에서 정보를 추출하여 JSON으로 보내줘.` }, { inlineData: { mimeType: file.type, data: base64Data } }] }],
          systemInstruction: { parts: [{ text: systemInstruction }] },
          generationConfig: { responseMimeType: "application/json" }
        };

        const result = await fetchGemini(payload);
        let rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
        const jsonMatch = rawText.match(/\[[\s\S]*\]/);
        if (jsonMatch) rawText = jsonMatch[0];

        const extractedData = JSON.parse(rawText);
        const validData = extractedData.filter(item => {
          const jNo = String(item?.jobNo || "").trim();
          return (jNo.startsWith('8') || jNo.startsWith('4'));
        }).map(item => {
          const cleanedSuburb = String(item.suburb || "Unknown")
             .replace(/[0-9]/g, '')
             .replace(/(Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Circuit|Cct|Way|Place|Pl|Close|Cl)$/i, '')
             .trim();
          return { jobNo: String(item.jobNo || "").trim(), wotNo: String(item.wotNo || "").trim(), company: String(item.company || "N/A"), suburb: cleanedSuburb || "Unknown" };
        });

        if (validData.length > 0) {
          const batch = writeBatch(db);
          validData.forEach(d => { batch.set(doc(collection(db, 'artifacts', appId, 'users', user.uid, 'jobs')), d); });
          await batch.commit();
          setUploadStatus(`${validData.length}개 추가 완료`);
        } else setUploadStatus("데이터 없음");
        e.target.value = "";
      };
      reader.readAsDataURL(file);
    } catch (err) { setUploadStatus("분석 실패"); } finally { setIsProcessing(false); }
  };

  const removeJob = async (id) => { if (user) await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'jobs', id)); };
  const resetAll = async () => { if (user && confirm("모든 데이터를 삭제하시겠습니까?")) { const batch = writeBatch(db); jobs.forEach(j => batch.delete(doc(db, 'artifacts', appId, 'users', user.uid, 'jobs', j.id))); await batch.commit(); } };

  const generateRouteInsight = async () => {
    if (!processedGroups || processedGroups.length === 0) return;
    setIsGeneratingInsight(true);
    setIsInsightOpen(true);
    try {
      const summaryText = processedGroups.map(g => `${g.suburb} (${g.distanceFromPrev.toFixed(1)}km)`).join(' -> ');
      const prompt = `빅토리아 물류 기사를 위해 다음 경로를 분석하고 운전 팁을 주세요: ${summaryText}`;
      const result = await fetchGemini({ contents: [{ parts: [{ text: prompt }] }] });
      setRouteInsight(result.candidates?.[0]?.content?.parts?.[0]?.text || "인사이트 생성 실패");
    } catch (e) { setRouteInsight("AI 분석 오류"); } finally { setIsGeneratingInsight(false); }
  };

  const draftDeliveryMessage = async (job) => {
    setActiveDraft({ job, text: "AI가 메시지를 작성 중입니다..." });
    try {
      const prompt = `배송 기사로서 ${job.company} 고객에게 보낼 정중한 SMS를 작성해 주세요.`;
      const result = await fetchGemini({ contents: [{ parts: [{ text: prompt }] }] });
      setActiveDraft({ job, text: result.candidates?.[0]?.content?.parts?.[0]?.text || "작성 불가." });
    } catch (error) { setActiveDraft({ job, text: "오류 발생." }); }
  };

  // --- Map Components ---
  const FallbackMap = () => {
    const warehouse = getSuburbInfo("Box Hill North");
    const home = homeSuburb ? getSuburbInfo(homeSuburb) : null;
    const routePoints = processedGroups || [];
    return (
      <div className="w-full h-full min-h-[900px] bg-slate-50 border border-slate-200 rounded-[3rem] overflow-hidden relative shadow-inner">
        <svg viewBox="0 0 100 100" className="w-full h-full p-8">
          <rect width="100" height="100" fill="#f8fafc" />
          {routePoints.length > 0 && (
            <>
              {/* Warehouse to First */}
              <line x1={warehouse.x} y1={warehouse.y} x2={routePoints[0].center.x} y2={routePoints[0].center.y} stroke="#cbd5e1" strokeWidth="0.2" strokeDasharray="1" />
              <text x={(warehouse.x + routePoints[0].center.x)/2} y={(warehouse.y + routePoints[0].center.y)/2} fontSize="1.2" fontWeight="bold" fill="#64748b" textAnchor="middle">
                {calculateRealDistance(warehouse, routePoints[0].center).toFixed(1)}km
              </text>
              
              {/* Route Lines */}
              {routePoints.map((g, i) => {
                if (i === routePoints.length - 1) return null;
                const next = routePoints[i+1];
                const midX = (g.center.x + next.center.x) / 2;
                const midY = (g.center.y + next.center.y) / 2;
                const dist = calculateRealDistance(g.center, next.center).toFixed(1);
                return (
                  <g key={`line-group-${i}`}>
                    <line x1={g.center.x} y1={g.center.y} x2={next.center.x} y2={next.center.y} stroke="#6366f1" strokeWidth="0.6" strokeLinecap="round" />
                    <text x={midX} y={midY} fontSize="1.2" fontWeight="black" fill="#4f46e5" textAnchor="middle" dy="-0.5">
                      {dist}km
                    </text>
                  </g>
                );
              })}
              {/* Home Line */}
              {home && (
                <g>
                   <line x1={routePoints[routePoints.length-1].center.x} y1={routePoints[routePoints.length-1].center.y} x2={home.x} y2={home.y} stroke="#10b981" strokeWidth="0.4" strokeDasharray="2" />
                   <text x={(routePoints[routePoints.length-1].center.x + home.x)/2} y={(routePoints[routePoints.length-1].center.y + home.y)/2} fontSize="1.2" fontWeight="bold" fill="#059669" textAnchor="middle">
                    {calculateRealDistance(routePoints[routePoints.length-1].center, home).toFixed(1)}km
                  </text>
                </g>
              )}
            </>
          )}
          <circle cx={warehouse.x} cy={warehouse.y} r="2" fill="#1e293b" />
          <text x={warehouse.x} y={warehouse.y - 3} textAnchor="middle" fontSize="1.8" fontWeight="900" fill="#1e293b">DEPOT</text>
          {routePoints.map((group, i) => (
            <g key={i} className="cursor-pointer" onClick={() => setSelectedMapGroup(group)}>
              <circle cx={group.center.x} cy={group.center.y} r="1.6" fill="#4f46e5" />
              <text x={group.center.x} y={group.center.y + 0.5} textAnchor="middle" fontSize="2" fontWeight="900" fill="white">{i + 1}</text>
              <text x={group.center.x} y={group.center.y + 4} textAnchor="middle" fontSize="1.5" fontWeight="bold" fill="#475569">{group.suburb}</text>
            </g>
          ))}
          {home && <g><circle cx={home.x} cy={home.y} r="2.5" fill="#059669" /><text x={home.x} y={home.y - 3.5} textAnchor="middle" fontSize="1.8" fontWeight="900" fill="#059669">HOME</text></g>}
        </svg>
      </div>
    );
  };

  const GoogleMap = () => {
    const mapRef = useRef(null);
    const warehouse = getSuburbInfo("Box Hill North");
    const home = homeSuburb ? getSuburbInfo(homeSuburb) : null;
    useEffect(() => {
      if (!googleMapsApiKey || !window.google) return;
      const bounds = new window.google.maps.LatLngBounds();
      const map = new window.google.maps.Map(mapRef.current, { center: { lat: warehouse.lat, lng: warehouse.lng }, zoom: 12, mapTypeControl: false, styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }] });
      new window.google.maps.Marker({ position: warehouse, map, icon: "https://maps.google.com/mapfiles/ms/icons/blue-dot.png", zIndex: 1 });
      bounds.extend(warehouse);
      const path = [warehouse];
      if (processedGroups) {
        const markerPositions = [];
        const MIN_DIST_KM = 0.25; 
        processedGroups.forEach((group, i) => {
          let pos = { lat: group.center.lat, lng: group.center.lng };
          const overlaps = markerPositions.filter(p => calculateRealDistance(p, pos) < MIN_DIST_KM);
          if (overlaps.length > 0) {
            const angle = 0.6 * overlaps.length;
            const radius = 0.002 * overlaps.length; 
            pos.lat += radius * Math.cos(angle);
            pos.lng += radius * Math.sin(angle);
          }
          markerPositions.push(pos);
          path.push(pos);
          const marker = new window.google.maps.Marker({
            position: pos, map,
            label: { text: (i + 1).toString(), color: "white", fontWeight: "900", fontSize: "8px" },
            icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#4f46e5", fillOpacity: 1, strokeWeight: 1, strokeColor: "#ffffff" },
            zIndex: 100 - i 
          });
          marker.addListener('click', () => setSelectedMapGroup(group));
          bounds.extend(pos);
          const prev = i === 0 ? warehouse : markerPositions[i-1];
          const mid = { lat: (prev.lat + pos.lat) / 2, lng: (prev.lng + pos.lng) / 2 };
          new window.google.maps.InfoWindow({ content: `<div style="font-size:8px; font-weight:800; color:#4f46e5; background:white; padding:1px 2px; border-radius:2px;">(${group.distanceFromPrev.toFixed(1)}km)</div>`, position: mid, disableAutoPan: true }).open(map);
        });
      }
      if (home) {
        path.push(home);
        new window.google.maps.Marker({ position: home, map, icon: "https://maps.google.com/mapfiles/ms/icons/green-dot.png" });
        bounds.extend(home);
      }
      new window.google.maps.Polyline({ path, geodesic: true, strokeColor: "#6366f1", strokeOpacity: 0.6, strokeWeight: 4, map });
      if ((processedGroups && processedGroups.length > 0) || home) { map.fitBounds(bounds); window.google.maps.event.addListenerOnce(map, 'bounds_changed', function() { if (this.getZoom() > 16) this.setZoom(16); }); }
    }, [processedGroups, homeSuburb]);
    return <div ref={mapRef} className="w-full h-full min-h-[900px] rounded-[3rem] border border-slate-200 shadow-inner overflow-hidden" />;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans print:bg-white antialiased">
      <nav className="no-print sticky top-0 bg-white/80 backdrop-blur-md border-b border-slate-200 z-50 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-4">
          <div className="bg-indigo-600 p-2.5 rounded-2xl shadow-lg"><Truck className="w-6 h-6 text-white" /></div>
          <div><h1 className="text-xl font-black tracking-tight text-slate-900 uppercase italic">VIC ROUTING <span className="text-indigo-600 font-extrabold">PRO</span></h1><p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-0.5">Precise Logi-Map</p></div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={resetAll} className="p-2.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all" title="Reset All"><RotateCcw className="w-5 h-5" /></button>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-4 md:p-10">
        <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-8 mb-10">
          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 p-8 hover:shadow-md transition-all">
            <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Home className="w-4 h-4" /> Destination (Home)</h2>
            <div className="relative">
              <input type="text" placeholder="Suburb" value={homeSuburb} onChange={(e) => {setHomeSuburb(e.target.value); saveHomeSuburb(e.target.value);}} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none font-bold" />
              <Save className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300" />
            </div>
          </div>

          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 p-8 flex items-center gap-4 relative group cursor-pointer hover:border-indigo-400 transition-all overflow-hidden">
            <input type="file" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,application/pdf" />
            <div className="bg-indigo-50 p-5 rounded-2xl group-hover:bg-indigo-600 group-hover:text-white transition-all"><Upload className="w-8 h-8" /></div>
            <div><p className="text-sm font-black text-slate-800 uppercase leading-none">Import Invoices</p><p className="text-[10px] text-slate-400 font-bold mt-1 uppercase truncate max-w-[150px]">{uploadStatus || "사진/문서 자동추출"}</p></div>
          </div>

          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 p-8 flex flex-col justify-between">
            <div className="flex justify-between items-center">
              <div className="flex gap-6">
                <div className="text-center"><p className="text-[10px] text-slate-400 font-black uppercase">Jobs</p><p className="text-3xl font-black">{jobs?.length || 0}</p></div>
                <div className="text-center px-6 border-l border-slate-100"><p className="text-[10px] text-slate-400 font-black uppercase">Stops</p><p className="text-3xl font-black text-indigo-600">{processedGroups?.length || 0}</p></div>
              </div>
              <button onClick={() => window.print()} disabled={!jobs || jobs.length === 0} className="bg-slate-900 text-white p-5 rounded-3xl hover:bg-slate-800 shadow-xl transition-all"><Printer className="w-6 h-6" /></button>
            </div>
          </div>
        </div>

        <section id="printable-area" className="bg-white rounded-[3rem] shadow-sm border border-slate-200 overflow-hidden print:border-none transition-all">
          <div className="no-print flex border-b border-slate-100 p-3 gap-3 bg-slate-50/30">
            <button onClick={() => setViewMode('list')} className={`flex-1 py-4 rounded-[1.5rem] font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${viewMode === 'list' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-400 hover:bg-white/50'}`}><List className="w-4 h-4" /> Sequence List</button>
            <button onClick={() => setViewMode('map')} className={`flex-1 py-4 rounded-[1.5rem] font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${viewMode === 'map' ? 'bg-white shadow-md text-indigo-600' : 'text-slate-400 hover:bg-white/50'}`}><MapIcon className="w-4 h-4" /> Route Map</button>
          </div>

          {viewMode === 'list' ? (
            <div className="divide-y divide-slate-100">
              {!processedGroups || processedGroups.length === 0 ? (
                <div className="p-32 text-center text-slate-200"><Truck className="w-24 h-24 mx-auto mb-6 opacity-10" /><p className="font-black text-slate-300 text-xl uppercase tracking-tighter">No Jobs to Route</p></div>
              ) : (
                processedGroups.map((group, idx) => (
                  <div key={group.groupId} className="page-break-avoid border-l-[12px] border-indigo-600">
                    <div className="bg-slate-50/50 px-10 py-8 flex items-center justify-between">
                      <div className="flex items-center gap-6">
                        <div className="bg-slate-900 text-white w-14 h-14 rounded-2xl flex items-center justify-center font-black text-2xl shadow-lg">{idx + 1}</div>
                        <div>
                          <h3 className="font-black text-2xl text-slate-900 uppercase tracking-tight">{group.suburb}</h3>
                          <p className="text-[10px] text-indigo-600 font-black uppercase tracking-widest mt-1 flex items-center gap-2">
                             <ArrowRight className="w-3 h-3" /> Step {idx + 1}: ({group.distanceFromPrev.toFixed(1)}km)
                          </p>
                        </div>
                      </div>
                    </div>
                    <table className="w-full text-left">
                      <tbody className="divide-y divide-slate-50">
                        {group.items.map((job, jIdx) => (
                          <tr key={job.id} className="hover:bg-indigo-50/30 transition-all group">
                            <td className="px-10 py-6 font-black text-slate-200 text-lg w-20 text-center">{jIdx + 1}</td>
                            <td className="px-10 py-6">
                              <p className="text-xl font-black text-slate-900 tracking-tighter">{job.jobNo}</p>
                              <p className="text-[11px] font-black text-indigo-500 font-mono mt-1 uppercase bg-indigo-50 px-2 py-0.5 rounded inline-block">WOT: {job.wotNo}</p>
                            </td>
                            <td className="px-10 py-6 font-black text-slate-700 text-lg group-hover:text-indigo-600 transition-colors">{job.company}</td>
                            <td className="px-10 py-6 text-right no-print opacity-0 group-hover:opacity-100 transition-opacity flex justify-end gap-3">
                               <button onClick={() => draftDeliveryMessage(job)} className="p-3.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-2xl transition-all"><MessageSquare className="w-5 h-5" /></button>
                               <button onClick={() => removeJob(job.id)} className="p-3.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"><Trash2 className="w-5 h-5" /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-4 h-auto min-h-[900px]">{googleMapsApiKey ? <GoogleMap /> : <FallbackMap />}</div>
          )}
        </section>
      </main>

      {/* Map Detail Popup */}
      {selectedMapGroup && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[200] flex items-center justify-center p-6 no-print">
          <div className="bg-white rounded-[3.5rem] shadow-2xl max-w-2xl w-full overflow-hidden border-8 border-slate-900 animate-in zoom-in-95 duration-200">
            <div className="bg-slate-900 p-10 text-white flex justify-between items-center">
              <div className="flex items-center gap-6">
                <div className="bg-indigo-600 w-16 h-16 rounded-2xl flex items-center justify-center font-black text-3xl shadow-lg">{selectedMapGroup.stopOrder}</div>
                <div><h3 className="text-3xl font-black uppercase tracking-tight">{selectedMapGroup.suburb}</h3><p className="text-xs text-slate-400 font-bold uppercase mt-1">{selectedMapGroup.items.length} Job(s) at this area</p></div>
              </div>
              <button onClick={() => setSelectedMapGroup(null)} className="p-3 hover:bg-white/10 rounded-full transition-colors"><X className="w-8 h-8" /></button>
            </div>
            <div className="p-10 max-h-[60vh] overflow-y-auto space-y-4 font-sans">
              {selectedMapGroup.items.map((item, i) => (
                <div key={i} className="bg-slate-50 p-8 rounded-[2.5rem] border border-slate-100 group hover:border-indigo-300 transition-all flex justify-between items-center">
                   <div><p className="text-xs font-black text-indigo-500 uppercase tracking-widest mb-1.5 font-mono">Job: {item.jobNo}</p><p className="text-2xl font-black text-slate-900 tracking-tight">{item.wotNo}</p><p className="text-sm font-bold text-slate-500 mt-1 uppercase italic">{item.company}</p></div>
                   <button onClick={() => { setSelectedMapGroup(null); draftDeliveryMessage(item); }} className="p-5 bg-white shadow-md rounded-2xl text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all"><MessageSquare className="w-6 h-6" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeDraft && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[210] flex items-center justify-center p-6 no-print">
          <div className="bg-white rounded-[3rem] shadow-2xl max-w-lg w-full overflow-hidden border border-white/20">
            <div className="bg-indigo-600 p-8 text-white flex justify-between items-start">
              <div><h3 className="text-xl font-black flex items-center gap-2 uppercase italic tracking-tighter"><Sparkles className="w-5 h-5 text-indigo-200" /> ✨ AI Message Draft</h3><p className="text-xs text-indigo-100 font-bold mt-1">Job: {activeDraft.job.jobNo} | {activeDraft.job.company}</p></div>
              <button onClick={() => setActiveDraft(null)} className="p-2 hover:bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-10 text-center">
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 font-medium text-slate-700 text-sm whitespace-pre-line min-h-[150px] text-left">
                {activeDraft.text}
              </div>
              <div className="mt-6 flex gap-3">
                <button onClick={() => { const el = document.createElement('textarea'); el.value = activeDraft.text; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el); }} className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-800 transition-all">Copy Text</button>
                <button onClick={() => draftDeliveryMessage(activeDraft.job)} className="flex-1 border border-indigo-200 text-indigo-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-50 transition-all">Regenerate</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xl z-[100] flex items-center justify-center p-6 no-print">
          <div className="bg-white p-16 rounded-[4rem] shadow-2xl text-center max-w-sm w-full animate-in zoom-in-90 border-8 border-indigo-600/10">
            <Loader2 className="w-20 h-20 animate-spin text-indigo-600 mx-auto mb-8" />
            <h3 className="text-2xl font-black uppercase tracking-tight text-slate-900">Marker Optimized</h3>
            <p className="text-slate-400 text-sm font-bold mt-2 uppercase tracking-widest">겹침 없는 지도 생성 중...</p>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
        body { font-family: 'Inter', sans-serif; }
        @media print {
          @page { margin: 1cm; size: A4 landscape; }
          .no-print { display: none !important; }
          #printable-area { display: block !important; border: none !important; }
          tr { page-break-inside: avoid; }
        }
      `}} />
    </div>
  );
};

export default App;