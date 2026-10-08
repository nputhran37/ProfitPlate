"use client";

import { useEffect, useState, useRef } from 'react';

export default function Home() {
  const [view, setView] = useState<'landing' | 'predictor'>('landing');

  // Input states
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [cost, setCost] = useState('');
  const [city, setCity] = useState('Bangalore');
  const [loc, setLoc] = useState('');
  const [cuisines, setCuisines] = useState('');
  const [restType, setRestType] = useState('Casual Dining');
  const [primaryCuisine, setPrimaryCuisine] = useState('');
  const [online, setOnline] = useState('Yes');
  const [booking, setBooking] = useState('Yes');
  const [isPureVeg, setIsPureVeg] = useState('No');

  // Metadata states
  const [metaCities, setMetaCities] = useState<string[]>(['Bangalore', 'Chennai', 'Delhi NCR', 'Hyderabad', 'Mumbai', 'Pune']);
  const [metaCityLocations, setMetaCityLocations] = useState<Record<string, string[]>>({});
  const [metaLocations, setMetaLocations] = useState<string[]>([]);
  const [metaRestTypes, setMetaRestTypes] = useState<string[]>([]);
  const [metaCuisines, setMetaCuisines] = useState<string[]>([]);
  const [metaFormatCostRanges, setMetaFormatCostRanges] = useState<Record<string, { min: number; max: number }>>({});

  const getFormatCostBounds = (formatName: string) => {
    if (metaFormatCostRanges && metaFormatCostRanges[formatName]) {
      return metaFormatCostRanges[formatName];
    }
    if (formatName.includes('Quick Bites') || formatName.includes('Bakery') || formatName.includes('Takeaway') || formatName.includes('Beverage')) {
      return { min: 100, max: 800 };
    }
    if (formatName.includes('Fine Dining') || formatName.includes('Lounge') || formatName.includes('Pub') || formatName.includes('Microbrewery')) {
      return { min: 1000, max: 5000 };
    }
    if (formatName.includes('Casual Dining') || formatName.includes('Cafe') || formatName.includes('Dhaba')) {
      return { min: 300, max: 2500 };
    }
    return { min: 150, max: 3000 };
  };

  const isNonBookingFormat = (formatName: string) => {
    const f = (formatName || '').toLowerCase();
    return f.includes('quick bites') || f.includes('bakery') || f.includes('takeaway') || 
           f.includes('delivery') || f.includes('beverage') || f.includes('kiosk') || 
           f.includes('food court') || f.includes('sweet shop');
  };

  useEffect(() => {
    let isMounted = true;
    const loadMetadata = async (retries = 4, delay = 1000) => {
      try {
        const res = await fetch("http://127.0.0.1:8000/metadata");
        if (!res.ok) throw new Error(`Server returned HTTP status ${res.status}`);
        const data = await res.json();
        
        if (!isMounted) return;
        
        if (data.cities) setMetaCities(data.cities);
        if (data.city_locations) setMetaCityLocations(data.city_locations);
        if (data.locations) setMetaLocations(data.locations);
        if (data.rest_types) setMetaRestTypes(data.rest_types);
        if (data.cuisines) setMetaCuisines(data.cuisines);
        if (data.format_cost_ranges) setMetaFormatCostRanges(data.format_cost_ranges);
        
        const initialCity = data.cities && data.cities.length > 0 ? data.cities[0] : 'Bangalore';
        setCity(initialCity);
        
        const locs = data.city_locations && data.city_locations[initialCity] ? data.city_locations[initialCity] : data.locations || [];
        if (locs.length > 0) setLoc(locs[0]);

        if (data.rest_types?.length > 0) setRestType(data.rest_types[0]);
        if (data.cuisines?.length > 0) {
          setPrimaryCuisine(data.cuisines[0]);
          setCuisines(data.cuisines[0]);
        }
      } catch (err) {
        if (!isMounted) return;
        if (retries > 0) {
          console.warn(`Could not load metadata from backend (retrying in ${delay}ms...):`, err);
          setTimeout(() => loadMetadata(retries - 1, delay * 1.5), delay);
        } else {
          console.error("Could not load metadata after multiple attempts. Is FastAPI backend running on port 8000?", err);
        }
      }
    };

    loadMetadata();
    return () => { isMounted = false; };
  }, []);

  const handleCityChange = (newCity: string) => {
    setCity(newCity);
    const locs = metaCityLocations[newCity] || metaLocations || [];
    if (locs.length > 0) {
      setLoc(locs[0]);
    }
  };

  const [resultVal, setResultVal] = useState<number | null>(null);
  const [isPromising, setIsPromising] = useState<boolean | null>(null);
  const [optimalThreshold, setOptimalThreshold] = useState<number>(0.40);
  const [baseValue, setBaseValue] = useState<number>(50.0);
  const [confidence, setConfidence] = useState<string>('high');
  const [dataSource, setDataSource] = useState<string>('historical_training_data');
  const [conceptPlausibility, setConceptPlausibility] = useState<string>('typical');
  const [cuisineFormatSampleSize, setCuisineFormatSampleSize] = useState<number>(0);
  const [liveCompetition, setLiveCompetition] = useState<{
    live_competitor_count: number;
    sample_names: string[];
    avg_rating: number;
    status: string;
    competitors_places?: Array<{
      name: string;
      rating: number;
      user_ratings_total: number;
      address: string;
      lat: number;
      lng: number;
      price_level?: number;
    }>;
    center_coords?: {
      lat: number;
      lng: number;
    } | null;
  } | null>(null);

  // What-If Simulator States
  const [simCost, setSimCost] = useState<number>(600);
  const [simOnline, setSimOnline] = useState<string>('Yes');
  const [simBooking, setSimBooking] = useState<string>('Yes');
  const [simVeg, setSimVeg] = useState<string>('No');
  const [simFormat, setSimFormat] = useState<string>('Casual Dining');
  const [simResultVal, setSimResultVal] = useState<number | null>(null);
  const [simPlausibility, setSimPlausibility] = useState<string>('typical');
  const [simLoading, setSimLoading] = useState<boolean>(false);

  const [marketContext, setMarketContext] = useState<{
    city: string;
    location: string;
    primary_cuisine: string;
    location_avg_success_rate: number;
    cuisine_avg_success_rate: number;
    price_bracket_competition: number;
  } | null>(null);

  const [insights, setInsights] = useState<{
    positive_factors: string[];
    negative_factors: string[];
  } | null>(null);

  const [shapValues, setShapValues] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const tickerItems = [
    'Multi-city coverage: Mumbai, Bangalore, Delhi NCR & more',
    'Zero target-leakage pre-launch AI model',
    'Cuisine x Format interaction modeling & plausibility scoring',
    'Interactive What-If Feasibility Simulator',
    'Geospatial competitor catchment map',
    'Know your success odds before signing a lease'
  ];

  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (view !== 'landing' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w: number;
    let h: number;
    let animationId: number;
    const particles: { x: number; y: number; vx: number; vy: number; r: number; a: number }[] = [];

    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 80; i++) {
        particles.push({
          x: Math.random() * 2000,
          y: Math.random() * 1200,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (Math.random() - 0.5) * 0.3,
          r: Math.random() * 2 + 0.5,
          a: Math.random()
        });
    }

    const drawParticles = () => {
        ctx.clearRect(0, 0, w, h);
        particles.forEach(p => {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = w;
          if (p.x > w) p.x = 0;
          if (p.y < 0) p.y = h;
          if (p.y > h) p.y = 0;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(193, 223, 31, ${p.a * 0.5})`;
          ctx.fill();
        });
        animationId = requestAnimationFrame(drawParticles);
    };
    drawParticles();

    return () => {
        window.removeEventListener('resize', resize);
        cancelAnimationFrame(animationId);
    };
  }, [view]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view]);

  // Scroll reveal setup
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) e.target.classList.add('in');
      });
    }, { threshold: 0.15 });

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  });

  // Dynamic Leaflet Map Loader
  useEffect(() => {
    if (view !== 'predictor' || resultVal === null || !liveCompetition?.center_coords) return;

    let mapInstance: any = null;
    let isCancelled = false;

    const loadAndInitMap = () => {
      const L = (window as any).L;
      if (!L) {
        if (!document.getElementById('leaflet-css')) {
          const cssLink = document.createElement('link');
          cssLink.id = 'leaflet-css';
          cssLink.rel = 'stylesheet';
          cssLink.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(cssLink);
        }

        if (!document.getElementById('leaflet-js')) {
          const script = document.createElement('script');
          script.id = 'leaflet-js';
          script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
          script.onload = () => {
            if (!isCancelled) initMap();
          };
          document.body.appendChild(script);
        } else {
          setTimeout(loadAndInitMap, 300);
        }
        return;
      }

      initMap();
    };

    const initMap = () => {
      const L = (window as any).L;
      if (!L) return;

      const mapContainer = document.getElementById('leaflet-competitor-map');
      if (!mapContainer) return;

      if ((mapContainer as any)._leaflet_id) {
        (mapContainer as any)._leaflet_id = null;
        mapContainer.innerHTML = '';
      }

      const center = liveCompetition.center_coords || { lat: 19.0760, lng: 72.8777 };
      mapInstance = L.map('leaflet-competitor-map').setView([center.lat, center.lng], 13);

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 19
      }).addTo(mapInstance);

      const siteIcon = L.divIcon({
        className: 'custom-site-icon',
        html: `<div style="background:#c1df1f; width:20px; height:20px; border-radius:50%; border:3px solid #000; box-shadow:0 0 12px #c1df1f"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      L.marker([center.lat, center.lng], { icon: siteIcon })
        .addTo(mapInstance)
        .bindPopup(`<strong>📍 Proposed Site (${loc}, ${city})</strong><br>Center catchment benchmark`);

      L.circle([center.lat, center.lng], {
        color: '#c1df1f',
        fillColor: '#c1df1f',
        fillOpacity: 0.12,
        radius: 1500
      }).addTo(mapInstance);

      if (liveCompetition.competitors_places) {
        liveCompetition.competitors_places.forEach((comp: any) => {
          const compIcon = L.divIcon({
            className: 'custom-comp-icon',
            html: `<div style="background:#ff6b6b; width:14px; height:14px; border-radius:50%; border:2px solid #fff; box-shadow:0 0 6px rgba(255,107,107,0.8)"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7]
          });

          L.marker([comp.lat, comp.lng], { icon: compIcon })
            .addTo(mapInstance)
            .bindPopup(`
              <div style="color:#111; font-family:sans-serif; font-size:12px; padding:2px;">
                <strong style="font-size:13px;">${comp.name}</strong><br/>
                <span style="color:#d97706; font-weight:bold;">★ ${comp.rating}</span> (${comp.user_ratings_total} reviews)<br/>
                <span style="color:#666; font-size:11px;">${comp.address}</span>
              </div>
            `);
        });
      }
    };

    loadAndInitMap();

    return () => {
      isCancelled = true;
      if (mapInstance) {
        try { mapInstance.remove(); } catch(e) {}
      }
    };
  }, [view, resultVal, liveCompetition]);

  const runWhatIfSimulation = async (newCost: number, newOnline: string, newBooking: string, newVeg: string, newFormat: string) => {
    setSimLoading(true);
    try {
      const res = await fetch("http://127.0.0.1:8000/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: city,
          location: loc,
          primary_cuisine: primaryCuisine,
          cost_for_two: newCost,
          online_order: newOnline,
          book_table: newBooking,
          is_pure_veg: newVeg === 'Yes' ? 1 : 0,
          cuisines: cuisines || primaryCuisine,
          rest_type: newFormat
        }),
      });
      const data = await res.json();
      const prob = data.success_probability !== undefined ? data.success_probability : data.probability;
      if (prob !== undefined) {
        setSimResultVal(prob);
        if (data.concept_plausibility) setSimPlausibility(data.concept_plausibility);
      }
    } catch (err) {
      console.error("Simulation error", err);
    }
    setSimLoading(false);
  };

  const handlePredict = async () => {
    setErrorMsg('');
    setResultVal(null);
    setLiveCompetition(null);
    if (!name || !cost || !loc || !primaryCuisine) {
      setErrorMsg('Please fill in all required fields marked with *');
      return;
    }

    setLoading(true);
    
    try {
      const response = await fetch("http://127.0.0.1:8000/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: city,
          location: loc,
          primary_cuisine: primaryCuisine,
          cost_for_two: parseFloat(cost),
          online_order: online,
          book_table: booking,
          is_pure_veg: isPureVeg === 'Yes' ? 1 : 0,
          cuisines: cuisines || primaryCuisine,
          rest_type: restType
        }),
      });

      const data = await response.json();
      const prob = data.success_probability !== undefined ? data.success_probability : data.probability;
      
      if (prob !== undefined) {
         setResultVal(prob);
         setIsPromising(data.is_promising ?? (prob >= 0.40));
         setOptimalThreshold(data.optimal_threshold || 0.40);
         if (data.confidence) setConfidence(data.confidence);
         if (data.data_source) setDataSource(data.data_source);
         if (data.concept_plausibility) setConceptPlausibility(data.concept_plausibility);
         if (data.cuisine_format_sample_size !== undefined) setCuisineFormatSampleSize(data.cuisine_format_sample_size);
         if (data.live_competition) setLiveCompetition(data.live_competition);
         if (data.base_value !== undefined) setBaseValue(data.base_value);
         if (data.market_context) setMarketContext(data.market_context);
         if (data.insights) setInsights(data.insights);
         
         // Synchronize What-If Simulator controls with submitted form values
         setSimCost(parseFloat(cost) || 600);
         setSimOnline(online);
         setSimBooking(booking);
         setSimVeg(isPureVeg);
         setSimFormat(restType);
         setSimResultVal(prob);
         setSimPlausibility(data.concept_plausibility || 'typical');

         const shapObj = data.shap_values || data.feature_contributions || {};
         setShapValues(shapObj);

         setTimeout(() => {
            const elm = document.getElementById("result-page");
            if (elm) elm.scrollIntoView({ behavior: 'smooth', block: 'start' });
         }, 100);
      } else {
         setErrorMsg(data.error || "An error occurred.");
      }
    } catch (e) {
      console.error(e);
      setErrorMsg('Could not connect to backend server. Make sure FastAPI is running on port 8000.');
    }
    setLoading(false);
  };

  const currentLocations = metaCityLocations[city] || metaLocations || [];

  const getScoreColor = (sp: number) => {
    return sp >= 70 ? '#c1df1f' : sp >= 45 ? '#ae8e1c' : '#9b3d12';
  };

  const resultScore = resultVal !== null ? Math.round(resultVal * 100) : 0;
  const scoreCol = getScoreColor(resultScore);

  const featureFriendlyNames: Record<string, string> = {
    'book_table_yes': 'Table Booking Availability',
    'location_avg_success_rate': 'Neighborhood Market Baseline',
    'cuisine_avg_success_rate': 'Cuisine Segment Demand',
    'cuisine_format_pair_success_rate': 'Cuisine × Format Concept Compatibility',
    'cost_log': 'Price Tier / Cost Structure',
    'price_bracket_competition': 'Price Bracket Competition Density',
    'online_order_yes': 'Online Ordering Availability',
    'primary_cuisine_enc': 'Cuisine Category Identity',
    'location_enc': 'Location Identity',
    'rest_type_enc': 'Restaurant Format Type',
    'num_cuisines': 'Cuisine Variety'
  };

  const shapList = Object.entries(shapValues)
    .filter(([key]) => featureFriendlyNames[key])
    .map(([key, val]) => ({
      feature: key,
      name: featureFriendlyNames[key] || key,
      impact: +(val * 100).toFixed(1)
    }))
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const renderMasterFooter = () => (
    <footer style={{
      background: 'linear-gradient(180deg, #23080e 0%, #150307 100%)',
      borderTop: '2px solid rgba(174,142,28,0.35)',
      boxShadow: '0 -4px 24px rgba(174,142,28,0.15)',
      padding: '4rem 3.5rem 2.5rem',
      color: '#f5ede0',
      position: 'relative',
      zIndex: 5
    }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '3rem', marginBottom: '3.5rem' }}>
        <div>
          <div className="app-logo" onClick={() => { setView('landing'); setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }} style={{ cursor: 'pointer', fontFamily: 'var(--font-display)', fontSize: '2.4rem', marginBottom: '0.8rem', letterSpacing: '0.04em' }}>
            <span style={{ color: '#c1df1f' }}>Profit</span><span style={{ color: '#ae8e1c' }}>Plate</span>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.65)', lineHeight: 1.7, maxWidth: 320, marginBottom: '1.2rem' }}>
            Multi-city pre-launch restaurant viability intelligence combining zero-leakage Random Forest ML & Google Places spatial catchment data.
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(193,223,31,0.08)', border: '1px solid rgba(193,223,31,0.25)', padding: '0.35rem 0.85rem', borderRadius: '4px', fontSize: '0.78rem', color: '#c1df1f', fontWeight: 600 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#c1df1f', display: 'inline-block' }}></span>
            Zero Target-Leakage Guaranteed
          </div>
        </div>

        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: '#ae8e1c', letterSpacing: '0.08em', marginBottom: '1rem', textTransform: 'uppercase' }}>
            Tier-1 Metros Live
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem', fontSize: '0.85rem', color: 'rgba(245,237,224,0.85)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Mumbai</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Bangalore</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Delhi NCR</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Hyderabad</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Chennai</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><span style={{ color: '#c1df1f' }}>●</span> Pune</span>
          </div>
        </div>

        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: '#ae8e1c', letterSpacing: '0.08em', marginBottom: '1rem', textTransform: 'uppercase' }}>
            Intelligence Engine
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.85rem', color: 'rgba(245,237,224,0.75)' }}>
            <span>⚡ Random Forest Classifier (74.5% Acc)</span>
            <span>🧠 Bayesian LOO Target Encoding (m=10)</span>
            <span>📊 Official SHAP TreeExplainer Attribution</span>
            <span>🌐 Google Places Spatial Competitor Catchment</span>
            <span>🎯 Concept Differentiation & Niche Market Guardrails</span>
          </div>
        </div>

        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: '#ae8e1c', letterSpacing: '0.08em', marginBottom: '1rem', textTransform: 'uppercase' }}>
            Navigation & Status
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.85rem' }}>
            <button onClick={() => { setView('landing'); setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }} style={{ background:'none', border:'none', color:'#c1df1f', textAlign:'left', cursor:'pointer', fontWeight:600, padding:0 }}>
              → Home Overview
            </button>
            <button onClick={() => { setView('predictor'); window.scrollTo({top:0, behavior:'smooth'}); }} style={{ background:'none', border:'none', color:'#f5ede0', textAlign:'left', cursor:'pointer', opacity:0.8, padding:0 }}>
              → Run Feasibility Predictor
            </button>
            {view === 'predictor' && resultVal !== null && (
              <>
                <button onClick={() => { document.getElementById('catchment-map')?.scrollIntoView({behavior:'smooth'}); }} style={{ background:'none', border:'none', color:'rgba(245,237,224,0.8)', textAlign:'left', cursor:'pointer', padding:0 }}>
                  → Spatial Catchment Map
                </button>
                <button onClick={() => { document.getElementById('whatif-simulator')?.scrollIntoView({behavior:'smooth'}); }} style={{ background:'none', border:'none', color:'rgba(245,237,224,0.8)', textAlign:'left', cursor:'pointer', padding:0 }}>
                  → What-If Counterfactual Simulator
                </button>
              </>
            )}
            <div style={{ marginTop:'0.6rem', padding:'0.45rem 0.85rem', background:'rgba(193,223,31,0.08)', border:'1px solid rgba(193,223,31,0.25)', borderRadius:'4px', color:'#c1df1f', fontSize:'0.78rem', display:'inline-flex', alignItems:'center', gap:'0.4rem', width:'fit-content' }}>
              <span style={{ width:6, height:6, borderRadius:'50%', background:'#c1df1f', display:'inline-block' }}></span>
              FastAPI Engine Online (Port 8000)
            </div>
          </div>
        </div>
      </div>

      <div style={{ borderTop: '1px solid rgba(174,142,28,0.18)', paddingTop: '1.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', fontSize: '0.82rem', color: 'rgba(245,237,224,0.45)', maxWidth: 1200, margin: '0 auto' }}>
        <div>© 2026 ProfitPlate. Zero-Leakage Pre-Launch Intelligence for Indian F&B.</div>
        <div style={{ display: 'flex', gap: '1.2rem', color: '#c1df1f', fontWeight: 600 }}>
          FastAPI • Random Forest • SHAP • Leaflet • Next.js
        </div>
      </div>
    </footer>
  );

  return (
    <>
      <nav style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.9rem 3.5rem',
        background: 'rgba(35, 8, 14, 0.94)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(174, 142, 28, 0.35)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
        transition: 'all 0.3s ease'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2.5rem' }}>
          <div 
            className="app-logo" 
            onClick={() => { setView('landing'); setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }} 
            style={{ cursor: 'pointer', fontFamily: 'var(--font-display)', fontSize: '2.2rem', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '0.6rem' }}
          >
            <div><span style={{ color: '#c1df1f' }}>Profit</span><span style={{ color: '#ae8e1c' }}>Plate</span></div>
            <span style={{ fontSize: '0.65rem', fontFamily: 'var(--ff-mono)', background: 'rgba(174,142,28,0.15)', color: '#ae8e1c', padding: '0.15rem 0.5rem', borderRadius: '3px', border: '1px solid rgba(174,142,28,0.3)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              PRE-LAUNCH INTEL
            </span>
          </div>

          <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <button 
              onClick={() => { setView('landing'); setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }}
              style={{ 
                background: 'transparent', 
                border: 'none', 
                color: view === 'landing' ? '#c1df1f' : 'rgba(245,237,224,0.7)', 
                cursor: 'pointer', 
                fontSize: '0.85rem', 
                fontWeight: 600, 
                transition: 'all 0.2s',
                borderBottom: view === 'landing' ? '2px solid #c1df1f' : '2px solid transparent',
                paddingBottom: '0.2rem'
              }}
            >
              Home
            </button>

            <button 
              onClick={() => { setView('predictor'); window.scrollTo({top:0, behavior:'smooth'}); }}
              style={{ 
                background: 'transparent', 
                border: 'none', 
                color: view === 'predictor' && resultVal === null ? '#c1df1f' : 'rgba(245,237,224,0.7)', 
                cursor: 'pointer', 
                fontSize: '0.85rem', 
                fontWeight: 600, 
                transition: 'all 0.2s',
                borderBottom: view === 'predictor' && resultVal === null ? '2px solid #c1df1f' : '2px solid transparent',
                paddingBottom: '0.2rem'
              }}
            >
              Predictor
            </button>

            {view === 'predictor' && resultVal !== null && (
              <>
                <button 
                  onClick={() => {
                    const el = document.getElementById('catchment-map');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  style={{ 
                    background: 'transparent', 
                    border: 'none', 
                    color: 'rgba(245,237,224,0.8)', 
                    cursor: 'pointer', 
                    fontSize: '0.85rem', 
                    fontWeight: 600, 
                    transition: 'color 0.2s',
                    paddingBottom: '0.2rem'
                  }}
                >
                  Catchment Map 📍
                </button>
                <button 
                  onClick={() => {
                    const el = document.getElementById('whatif-simulator');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  style={{ 
                    background: 'transparent', 
                    border: 'none', 
                    color: 'rgba(245,237,224,0.8)', 
                    cursor: 'pointer', 
                    fontSize: '0.85rem', 
                    fontWeight: 600, 
                    transition: 'color 0.2s',
                    paddingBottom: '0.2rem'
                  }}
                >
                  What-If Simulator ⚡
                </button>
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem' }}>
          <span style={{ background: 'rgba(193,223,31,0.12)', color: '#c1df1f', padding: '0.35rem 0.85rem', borderRadius: '20px', fontSize: '0.78rem', fontWeight: 600, border: '1px solid rgba(193,223,31,0.3)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#c1df1f', display: 'inline-block', boxShadow: '0 0 10px #c1df1f' }}></span>
            {view === 'predictor' && resultVal !== null ? 'Live Prediction Ready' : '6 Tier-1 Metros Live'}
          </span>

          {view === 'landing' && (
            <button 
              onClick={() => { setView('predictor'); window.scrollTo({top:0, behavior:'smooth'}); }}
              style={{
                background: '#c1df1f',
                color: '#650d1b',
                border: 'none',
                padding: '0.65rem 1.6rem',
                borderRadius: '4px',
                fontFamily: 'var(--font-body)',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                letterSpacing: '0.05em',
                transition: 'all 0.2s',
                boxShadow: '0 0 12px rgba(193,223,31,0.35)'
              }}
            >
              TRY PREDICTOR →
            </button>
          )}

          {view === 'predictor' && resultVal === null && (
            <button 
              onClick={() => { setView('landing'); window.scrollTo({top:0, behavior:'smooth'}); }}
              style={{
                background: 'transparent',
                color: '#ae8e1c',
                border: '1px solid rgba(174,142,28,0.4)',
                padding: '0.55rem 1.4rem',
                borderRadius: '4px',
                fontFamily: 'var(--font-body)',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                letterSpacing: '0.05em',
                transition: 'all 0.2s'
              }}
            >
              ← BACK TO HOME
            </button>
          )}

          {view === 'predictor' && resultVal !== null && (
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button 
                onClick={() => { setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }}
                style={{
                  background: 'transparent',
                  color: '#ae8e1c',
                  border: '1px solid rgba(174,142,28,0.4)',
                  padding: '0.55rem 1.2rem',
                  borderRadius: '4px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  letterSpacing: '0.05em',
                  transition: 'all 0.2s'
                }}
              >
                ↺ NEW ANALYSIS
              </button>
              <button 
                onClick={() => window.print()}
                style={{
                  background: '#c1df1f',
                  color: '#650d1b',
                  border: 'none',
                  padding: '0.55rem 1.2rem',
                  borderRadius: '4px',
                  fontFamily: 'var(--font-body)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  letterSpacing: '0.05em',
                  transition: 'all 0.2s',
                  boxShadow: '0 0 10px rgba(193,223,31,0.3)'
                }}
              >
                EXPORT REPORT 📄
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* LANDING PAGE */}
      <div id="landing" style={{ display: view === 'landing' ? 'block' : 'none' }}>
        <section id="hero" style={{ 
          minHeight: '100vh', 
          display: 'flex', 
          flexDirection: 'column', 
          justifyContent: 'center', 
          position: 'relative', 
          overflow: 'hidden', 
          padding: '7rem 3rem 3rem',
          backgroundImage: 'url("/hotel.jpg")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed'
        }}>
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.65)', zIndex: 1 }}></div>
          <canvas ref={canvasRef} id="heroCanvas" style={{ position: 'absolute', inset: 0, zIndex: 1, opacity: 0.4 }}></canvas>

          <div className="hero-content" style={{ zIndex: 2 }}>
            <div className="pre-tag" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>Multi-City AI Restaurant Intelligence</div>
            <h1 className="hero-title" style={{ textShadow: '0 4px 12px rgba(0,0,0,0.8)' }}>
              KNOW<br/>
              <span className="accent">BEFORE</span>
              <span className="accent2" style={{ textShadow: 'none' }}> YOU</span><br/>INVEST
            </h1>
            <p className="hero-sub" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.8)', color: '#fff' }}>
              Predict pre-launch restaurant viability across Tier-1 Metros (Mumbai, Bangalore, Delhi NCR, Hyderabad, Chennai, Pune) using zero-leakage machine learning.
            </p>
            <div className="hero-cta">
              <button className="btn-primary" onClick={() => setView('predictor')} style={{ boxShadow: '0 4px 12px rgba(193,223,31,0.3)' }}><span>Predict my restaurant →</span></button>
              <button className="btn-outline" onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} style={{ color: '#fff', borderColor: '#fff' }}>See how it works</button>
            </div>
          </div>

          <div className="scroll-indicator" style={{ zIndex: 2 }}>
            <div className="scroll-line"></div>
            <span style={{ textShadow: '0 1px 2px rgba(0,0,0,0.8)', color: '#fff' }}>Scroll to explore</span>
          </div>
        </section>

        <div className="ticker">
          <div className="ticker-inner" id="ticker-inner">
             {[...tickerItems, ...tickerItems].map((t, idx) => (
               <span key={idx} className="ticker-item">
                 {t}<span>✦</span>
               </span>
             ))}
          </div>
        </div>

        <section id="features" style={{ padding: '7rem 3rem' }}>
          <div className="reveal">
            <div className="section-eyebrow">Why ProfitPlate</div>
            <div className="section-title">DATA THAT<br/><em>feeds</em> GROWTH</div>
          </div>
          <div className="features-grid reveal">
            <div className="feat">
              <div className="feat-num">01</div>
              <div className="feat-title">Instant success score</div>
              <div className="feat-desc">Get a 0–100 viability score in seconds, powered by analysis of thousands of restaurant data points across India.</div>
            </div>
            <div className="feat">
              <div className="feat-num">02</div>
              <div className="feat-title">Location intelligence</div>
              <div className="feat-desc">Understand how your neighbourhood, catchment, and local competition shape your odds before you sign a lease.</div>
            </div>
            <div className="feat">
              <div className="feat-num">03</div>
              <div className="feat-title">Menu-market fit</div>
              <div className="feat-desc">Find out if your cuisine mix and dish selection resonates with real demand patterns in your area.</div>
            </div>
            <div className="feat">
              <div className="feat-num">04</div>
              <div className="feat-title">Pricing analysis</div>
              <div className="feat-desc">Is your price point a strength or a liability? Know exactly how your cost-per-cover positions you in the market.</div>
            </div>
            <div className="feat">
              <div className="feat-num">05</div>
              <div className="feat-title">Channel strategy</div>
              <div className="feat-desc">Online ordering, table booking, dine-in — find the channel mix that maximises your revenue potential.</div>
            </div>
            <div className="feat">
              <div className="feat-num">06</div>
              <div className="feat-title">Actionable playbook</div>
              <div className="feat-desc">Not just a score — a ranked list of the exact changes that will move the needle most for your specific restaurant.</div>
            </div>
          </div>
        </section>

        <section id="how">
          <div className="reveal" style={{ textAlign: 'center', marginBottom: '4rem' }}>
            <div className="section-eyebrow" style={{ textAlign: 'center' }}>The process</div>
            <div className="section-title" style={{ textAlign: 'center' }}>FOUR STEPS<br/>TO <em>clarity</em></div>
          </div>
          <div className="steps reveal">
            <div className="step">
              <div className="step-circle">1</div>
              <div className="step-title">Enter details</div>
              <div className="step-desc">Fill in your restaurant profile — name, city, location, cuisines, and pricing.</div>
            </div>
            <div className="step">
              <div className="step-circle">2</div>
              <div className="step-title">AI analyses</div>
              <div className="step-desc">Our zero-leakage model cross-references your inputs against historical market benchmarks.</div>
            </div>
            <div className="step">
              <div className="step-circle">3</div>
              <div className="step-title">Get your score</div>
              <div className="step-desc">Receive an overall pre-launch feasibility probability plus market context insights.</div>
            </div>
            <div className="step">
              <div className="step-circle">4</div>
              <div className="step-title">Act on insights</div>
              <div className="step-desc">Maximise your restaurant's potential based on empirical data.</div>
            </div>
          </div>
        </section>

        <div className="big-quote reveal" style={{ 
          position: 'relative',
          backgroundImage: 'url("/food.jpg")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
          padding: '10rem 3rem',
          border: 'none'
        }}>
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.75)', zIndex: 1 }}></div>
          <blockquote style={{ position: 'relative', zIndex: 2, textShadow: '0 4px 12px rgba(0,0,0,0.9)' }}>
            "The difference between restaurants that thrive and those that close in six months isn't luck — it's <em style={{ textShadow: '0 0 10px rgba(193,223,31,0.5)' }}>knowing your numbers</em> before you open."
          </blockquote>
        </div>

        <div className="cta-section reveal">
          <div className="cta-left">
            <h2>READY TO <span>FIND OUT?</span></h2>
            <p>It takes less than two minutes to enter your details and get a prediction that could save you lakhs — or confirm you're on the right path.</p>
          </div>
          <div className="cta-right">
            <button className="btn-big" onClick={() => setView('predictor')}>START PREDICTING</button>
          </div>
        </div>

        {renderMasterFooter()}
      </div>

      {/* PREDICTOR PAGE */}
      <div id="predictor" className={view === 'predictor' ? 'active' : ''} style={{ 
        display: view === 'predictor' ? 'block' : 'none',
        position: 'relative',
        backgroundImage: 'url("/predict.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        minHeight: '100vh'
      }}>
        <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(50, 10, 15, 0.85)', zIndex: 0 }}></div>
        
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 700, margin: '0 auto' }}>
          <button className="back-btn" onClick={() => setView('landing')}>← Back to home</button>
        </div>

        <div className="pred-header" style={{ position: 'relative', zIndex: 1 }}>
          <h1 style={{ textShadow: '0 4px 12px rgba(0,0,0,0.8)' }}>PREDICT YOUR<br/><span style={{ textShadow: 'none' }}>RESTAURANT</span></h1>
          <p style={{ textShadow: '0 2px 6px rgba(0,0,0,0.8)', color: '#fff' }}>Zero-leakage pre-launch feasibility analysis for Tier-1 Indian Metros.</p>
        </div>

        <div className="pred-form" style={{ position: 'relative', zIndex: 1 }}>
          <div className="form-card" style={{ backgroundColor: 'rgba(101,13,27,0.6)', backdropFilter: 'blur(10px)' }}>
            <div className="form-card-title">1. Restaurant Identity</div>
            <div className="frow full">
              <div className="fgroup">
                <label>Restaurant name *</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Bombay Bistro" />
              </div>
            </div>
            <div className="frow">
              <div className="fgroup">
                <label>Online ordering *</label>
                <div className="tog-row">
                  <button className={`tog ${online === 'Yes' ? 'active' : ''}`} onClick={() => setOnline('Yes')}>Yes</button>
                  <button className={`tog ${online === 'No' ? 'active' : ''}`} onClick={() => setOnline('No')}>No</button>
                </div>
              </div>
              <div className="fgroup">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Table booking *</span>
                  {isNonBookingFormat(restType) && (
                    <span style={{ fontSize: '0.68rem', color: '#ae8e1c', textTransform: 'none' }}>🔒 N/A for Counter Formats</span>
                  )}
                </label>
                <div className="tog-row">
                  <button 
                    className={`tog ${booking === 'Yes' && !isNonBookingFormat(restType) ? 'active' : ''}`} 
                    disabled={isNonBookingFormat(restType)}
                    style={isNonBookingFormat(restType) ? { opacity: 0.4, cursor: 'not-allowed' } : {}}
                    onClick={() => setBooking('Yes')}
                  >
                    Yes
                  </button>
                  <button 
                    className={`tog ${booking === 'No' || isNonBookingFormat(restType) ? 'active' : ''}`} 
                    disabled={isNonBookingFormat(restType)}
                    style={isNonBookingFormat(restType) ? { cursor: 'not-allowed' } : {}}
                    onClick={() => setBooking('No')}
                  >
                    No
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="form-card" style={{ backgroundColor: 'rgba(101,13,27,0.6)', backdropFilter: 'blur(10px)' }}>
            <div className="form-card-title">2. City & Location Intelligence</div>
            <div className="frow">
              <div className="fgroup">
                <label>Target City *</label>
                <select 
                  value={city} 
                  onChange={(e) => handleCityChange(e.target.value)} 
                  style={{ background: 'rgba(0,0,0,0.5)', color: '#f5ede0', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 4, padding: '0.8rem 1rem', width: '100%', height: '48px', fontSize: '0.95rem' }}
                >
                  {metaCities.map((c) => (
                    <option key={c} value={c} style={{ background: '#30080d', color: '#f5ede0' }}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="fgroup">
                <label>Neighborhood Location ({city}) *</label>
                <select 
                  value={loc} 
                  onChange={(e) => setLoc(e.target.value)} 
                  style={{ background: 'rgba(0,0,0,0.5)', color: '#f5ede0', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 4, padding: '0.8rem 1rem', width: '100%', height: '48px', fontSize: '0.95rem' }}
                >
                  {currentLocations.map((l) => (
                    <option key={l} value={l} style={{ background: '#30080d', color: '#f5ede0' }}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="form-card" style={{ backgroundColor: 'rgba(101,13,27,0.6)', backdropFilter: 'blur(10px)' }}>
            <div className="form-card-title">3. Cuisine & Concept Setup</div>
            <div className="frow">
              <div className="fgroup">
                <label>Primary Cuisine *</label>
                <select 
                  value={primaryCuisine} 
                  onChange={(e) => {
                    setPrimaryCuisine(e.target.value);
                    setCuisines(e.target.value);
                  }}
                  style={{ background: 'rgba(0,0,0,0.5)', color: '#f5ede0', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 4, padding: '0.8rem 1rem', width: '100%', height: '48px', fontSize: '0.95rem' }}
                >
                  {metaCuisines.map((c) => (
                    <option key={c} value={c} style={{ background: '#30080d', color: '#f5ede0' }}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="fgroup">
                <label>Cost for two (₹) *</label>
                <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="e.g. 600" />
              </div>
            </div>
            <div className="frow">
              <div className="fgroup">
                <label>Restaurant Format</label>
                <select 
                  value={restType} 
                  onChange={(e) => setRestType(e.target.value)}
                  style={{ background: 'rgba(0,0,0,0.5)', color: '#f5ede0', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 4, padding: '0.8rem 1rem', width: '100%', height: '48px', fontSize: '0.95rem' }}
                >
                  {metaRestTypes.map((r) => (
                    <option key={r} value={r} style={{ background: '#30080d', color: '#f5ede0' }}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="fgroup">
                <label>Pure Vegetarian Option</label>
                <div className="tog-row">
                  <button className={`tog ${isPureVeg === 'Yes' ? 'active' : ''}`} onClick={() => setIsPureVeg('Yes')}>Yes</button>
                  <button className={`tog ${isPureVeg === 'No' ? 'active' : ''}`} onClick={() => setIsPureVeg('No')}>No</button>
                </div>
              </div>
            </div>
          </div>

          {errorMsg && <div style={{ color: '#ff6b6b', textAlign: 'center', marginBottom: '1rem', fontWeight: 600 }}>{errorMsg}</div>}

          <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
            <button className="btn-big" onClick={handlePredict} disabled={loading}>
              {loading ? 'ANALYZING MARKET DATA...' : 'PREDICT SUCCESS PROBABILITY'}
            </button>
          </div>
        </div>

        {resultVal === null && (
          <div style={{ marginTop: '5rem', position: 'relative', zIndex: 1 }}>
            {renderMasterFooter()}
          </div>
        )}

        {/* FULL SCREEN DEDICATED RESULTS PAGE */}
        {!loading && resultVal !== null && (
          <div id="result-page" style={{ display: 'block', position: 'absolute', top: 0, left: 0, width: '100%', minHeight: '100vh', background: 'var(--c1)', zIndex: 10, paddingTop: '4.5rem' }}>
            <div style={{ padding: '0.8rem 3.5rem', display: 'flex', justifyContent: 'flex-end', borderBottom: '1px solid rgba(174,142,28,0.15)', background: 'rgba(35,8,14,0.6)' }}>
              <div className="res-date" style={{ fontFamily: 'var(--ff-mono)', fontSize: '0.72rem', letterSpacing: '0.1em', color: 'rgba(245,237,224,0.5)' }}>
                REPORT GENERATED: {new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'}).toUpperCase()}
              </div>
            </div>

            <div className="score-hero reveal in">
              <div className="score-left">
                <div className="score-dial-wrap">
                  <svg className="score-svg" width="200" height="200" viewBox="0 0 200 200">
                    <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(174,142,28,0.1)" strokeWidth="3"/>
                    <circle cx="100" cy="100" r="60" fill="none" stroke="rgba(174,142,28,0.06)" strokeWidth="1"/>
                    <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(245,237,224,0.06)" strokeWidth="8" strokeDasharray="502" strokeDashoffset="0" transform="rotate(-90 100 100)"/>
                    <circle cx="100" cy="100" r="80" fill="none" stroke={scoreCol} strokeWidth="8" strokeLinecap="round" strokeDasharray="502" strokeDashoffset={502 - (502 * (resultScore/100))} transform="rotate(-90 100 100)" style={{ transition: 'stroke-dashoffset 1.5s ease-out' }}/>
                  </svg>
                  <div className="score-num-wrap">
                    <div className="score-big-num">{resultScore}</div>
                    <div className="score-denom">/ 100</div>
                  </div>
                </div>
                <div className="score-verdict-tag" style={{ 
                  background: resultScore >= 70 ? 'rgba(193,223,31,0.12)' : resultScore >= 45 ? 'rgba(174,142,28,0.12)' : 'rgba(155,61,18,0.2)',
                  color: scoreCol,
                  border: `1px solid ${scoreCol}40`
                }}>
                  {resultScore >= 70 ? 'HIGH POTENTIAL' : resultScore >= 45 ? 'PROMISING' : 'NEEDS WORK'}
                </div>
              </div>

              <div className="score-right">
                <div className="res-restaurant-name">{name || "YOUR RESTAURANT"}</div>
                <div className="res-verdict">{resultScore >= 70 ? 'WILL THRIVE' : resultScore >= 45 ? 'COULD SURVIVE' : 'RISKY ENDEAVOUR'}</div>
                <div className="res-summary">
                  {resultScore >= 70 
                    ? `Our random forest model indicates a strong market fit for ${name || "your restaurant"} in ${loc}, ${city} with a ${(resultVal*100).toFixed(1)}% pre-launch feasibility rating.` 
                    : resultScore >= 45 
                    ? `Decent fundamentals in ${loc}, ${city}. Strategic positioning and pricing will dictate whether ${name || "this concept"} thrives.`
                    : `Statistically, this restaurant concept faces headwinds in ${loc}, ${city} against local market dynamics.`}
                </div>
                <div className="score-pills">
                  <div className="s-pill highlight">{primaryCuisine || 'Cuisine'}</div>
                  <div className="s-pill">{loc}, {city}</div>
                  <div className="s-pill">₹{cost || '0'} for two</div>
                  <div className="s-pill">{online === 'Yes' ? 'Online orders' : 'Dine-in only'}</div>
                  <div className="s-pill" style={{ 
                    background: confidence === 'high' ? 'rgba(193,223,31,0.15)' : confidence === 'medium' ? 'rgba(174,142,28,0.2)' : 'rgba(155,61,18,0.25)',
                    color: confidence === 'high' ? '#c1df1f' : confidence === 'medium' ? '#ffd700' : '#ff6b6b',
                    borderColor: confidence === 'high' ? 'rgba(193,223,31,0.4)' : confidence === 'medium' ? 'rgba(174,142,28,0.5)' : 'rgba(155,61,18,0.5)',
                    fontWeight: 600
                  }}>
                    {confidence === 'high' ? '🟢 High Confidence (Historical Data)' : confidence === 'medium' ? '🟡 Medium Confidence (Google Places Live)' : '🔴 Low Confidence (Baseline)'}
                  </div>
                </div>
              </div>
            </div>

            {conceptPlausibility !== "typical" && (
              <div className="reveal in" style={{
                margin: '1.5rem 3rem 0',
                padding: '1.1rem 1.5rem',
                background: conceptPlausibility === "unseen" ? 'rgba(174, 142, 28, 0.14)' : 'rgba(193, 223, 31, 0.12)',
                border: conceptPlausibility === "unseen" ? '1px solid rgba(174, 142, 28, 0.45)' : '1px solid rgba(193, 223, 31, 0.4)',
                borderRadius: '8px',
                color: conceptPlausibility === "unseen" ? '#ffd700' : '#c1df1f',
                fontSize: '0.92rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem'
              }}>
                <span style={{ fontSize: '1.3rem' }}>💡</span>
                <div>
                  {conceptPlausibility === "unseen" 
                    ? `Pioneering Concept Pairing: "${primaryCuisine} + ${restType}" is an innovative, underexplored market segment with high differentiation potential. Feasibility is evaluated using regional category priors and local area baselines.`
                    : `Niche Market Concept: "${primaryCuisine} + ${restType}" is a specialized pairing with limited direct competition in this market (${cuisineFormatSampleSize} benchmark peers).`
                  }
                </div>
              </div>
            )}

            <div className="data-strip reveal in">
              <div className="data-cell">
                <div className="data-cell-label">Area Baseline</div>
                <div className="data-cell-value">{(marketContext?.location_avg_success_rate ? marketContext.location_avg_success_rate * 100 : 50).toFixed(1)}%</div>
                <div className="data-cell-sub">Neighborhood success</div>
              </div>
              <div className="data-cell">
                <div className="data-cell-label">Cuisine Demand</div>
                <div className="data-cell-value">{(marketContext?.cuisine_avg_success_rate ? marketContext.cuisine_avg_success_rate * 100 : 50).toFixed(1)}%</div>
                <div className="data-cell-sub">{primaryCuisine} benchmark</div>
              </div>
              <div className="data-cell">
                <div className="data-cell-label">Cost for two</div>
                <div className="data-cell-value">₹{parseInt(cost || "0").toLocaleString('en-IN')}</div>
                <div className="data-cell-sub">Approx. per visit</div>
              </div>
              <div className="data-cell">
                <div className="data-cell-label">Nearby Competition</div>
                <div className="data-cell-value">{marketContext?.price_bracket_competition || 0}</div>
                <div className="data-cell-sub">
                  {dataSource === 'live_google_places' 
                    ? `Total nearby on Google Maps (all price tiers)` 
                    : `In ₹${parseInt(cost || "0").toLocaleString('en-IN')} price bracket`}
                </div>
              </div>
            </div>

            {liveCompetition && (
              <div className="reveal in" style={{
                margin: '1.5rem 3rem 0',
                padding: '1.2rem 1.5rem',
                background: 'rgba(174,142,28,0.12)',
                border: '1px solid rgba(174,142,28,0.35)',
                borderRadius: '8px',
                color: '#f5ede0'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', letterSpacing: '0.05em', color: '#c1df1f' }}>
                    <span>🌐</span> GOOGLE PLACES LIVE MARKET INTELLIGENCE
                  </div>
                  <div style={{ background: 'rgba(193,223,31,0.15)', color: '#c1df1f', padding: '0.25rem 0.65rem', borderRadius: '4px', fontSize: '0.82rem', fontWeight: 600, border: '1px solid rgba(193,223,31,0.3)' }}>
                    {liveCompetition.avg_rating > 0 ? `Avg Competitor Rating: ${liveCompetition.avg_rating} ★` : 'Live Benchmark Active'}
                  </div>
                </div>
                <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.85)', marginBottom: '0.75rem' }}>
                  Found <strong>{liveCompetition.live_competitor_count}</strong> total active competitors on Google Maps for <em>{primaryCuisine}</em> near <em>{loc}, {city}</em> (raw nearby count, all price tiers):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {liveCompetition.sample_names.map((n, idx) => (
                    <span key={idx} style={{ background: 'rgba(0,0,0,0.5)', padding: '0.3rem 0.75rem', borderRadius: '12px', fontSize: '0.82rem', border: '1px solid rgba(245,237,224,0.2)', color: '#f5ede0' }}>
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* GEOSPATIAL COMPETITOR & CATCHMENT MAP */}
            {liveCompetition?.center_coords && (
              <div id="catchment-map" className="reveal in" style={{ margin: '2rem 3rem', background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 8, padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: '#f5ede0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      🗺️ GEOSPATIAL COMPETITOR & CATCHMENT MAP
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'rgba(245,237,224,0.7)', marginTop: '0.2rem' }}>
                      Interactive 1.5km catchment radius benchmark centered on {loc}, {city}. Click pins for competitor ratings.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', color: '#f5ede0' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><span style={{ display: 'inline-block', width: 10, height: 10, background: '#c1df1f', borderRadius: '50%' }}></span> Proposed Site</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><span style={{ display: 'inline-block', width: 10, height: 10, background: '#ff6b6b', borderRadius: '50%' }}></span> Competitor</span>
                  </div>
                </div>
                <div id="leaflet-competitor-map" style={{ width: '100%', height: '380px', borderRadius: '6px', border: '1px solid rgba(245,237,224,0.15)', overflow: 'hidden' }}></div>
              </div>
            )}

            {/* MINI TICKER */}
            <div className="mini-ticker">
              <div className="mini-ticker-inner">
                {[name.toUpperCase(), 'Analysis complete', `Success score: ${resultScore}`, 'ProfitPlate intelligence']
                  .concat([name.toUpperCase(), 'Analysis complete', `Success score: ${resultScore}`, 'ProfitPlate intelligence'])
                  .concat([name.toUpperCase(), 'Analysis complete', `Success score: ${resultScore}`, 'ProfitPlate intelligence'])
                  .map((item, idx) => (
                    <span key={idx} className="mini-ticker-item">{item} ✦</span>
                  ))}
              </div>
            </div>

            {/* SHAP EXPLAINABILITY GRID */}
            {shapList.length > 0 && (
              <div className="shap-section reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 8, padding: '1.8rem' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#f5ede0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  MODEL ATTRIBUTION DRIVERS (SHAP EXPLAINABILITY)
                </div>
                <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.7)', margin: '0.4rem 0 1.5rem 0' }}>
                  Baseline model expectation is <strong>{baseValue.toFixed(1)}%</strong>. Here is how your specific inputs pushed your final prediction to <strong>{(resultVal * 100).toFixed(1)}%</strong>:
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.85rem' }}>
                  {shapList.map((item) => (
                    <div 
                      key={item.feature} 
                      style={{ 
                        background: 'rgba(0,0,0,0.35)', 
                        border: `1px solid ${item.impact >= 0 ? 'rgba(193,223,31,0.3)' : 'rgba(255,107,107,0.3)'}`, 
                        borderRadius: 6, 
                        padding: '0.85rem 1.1rem', 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center' 
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600 }}>{item.name}</div>
                        <div style={{ fontSize: '0.73rem', color: 'rgba(245,237,224,0.45)', fontFamily: 'monospace', marginTop: '0.15rem' }}>{item.feature}</div>
                      </div>
                      <div style={{ 
                        fontSize: '1rem', 
                        fontWeight: 700, 
                        color: item.impact >= 0 ? '#c1df1f' : '#ff6b6b',
                        background: item.impact >= 0 ? 'rgba(193,223,31,0.1)' : 'rgba(255,107,107,0.1)',
                        padding: '0.25rem 0.6rem',
                        borderRadius: 4,
                        border: `1px solid ${item.impact >= 0 ? 'rgba(193,223,31,0.2)' : 'rgba(255,107,107,0.2)'}`
                      }}>
                        {item.impact >= 0 ? `+${item.impact}%` : `${item.impact}%`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* WHAT-IF CONCEPT SIMULATOR */}
            <div id="whatif-simulator" className="reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(20,8,12,0.85)', border: '1px solid rgba(193,223,31,0.4)', borderRadius: 10, padding: '2rem', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#c1df1f', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    🎛️ WHAT-IF CONCEPT OPTIMIZER (LIVE COUNTERFACTUAL SIMULATOR)
                  </div>
                  <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.2rem' }}>
                    Tweak operational variables in real time to simulate how strategic adjustments alter your overall success probability.
                  </div>
                </div>

                {simResultVal !== null && (
                  <div style={{ background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(193,223,31,0.3)', borderRadius: 8, padding: '0.8rem 1.4rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.73rem', color: 'rgba(245,237,224,0.6)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Simulated Probability</div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', justifyContent: 'center', marginTop: '0.2rem' }}>
                      <span style={{ fontSize: '1.8rem', fontWeight: 800, color: (simResultVal * 100) >= 70 ? '#c1df1f' : (simResultVal * 100) >= 45 ? '#ae8e1c' : '#ff6b6b' }}>
                        {(simResultVal * 100).toFixed(1)}%
                      </span>
                      {resultVal !== null && (
                        <span style={{ 
                          fontSize: '0.88rem', 
                          fontWeight: 700, 
                          color: (simResultVal - resultVal) >= 0 ? '#c1df1f' : '#ff6b6b',
                          background: (simResultVal - resultVal) >= 0 ? 'rgba(193,223,31,0.15)' : 'rgba(255,107,107,0.15)',
                          padding: '0.15rem 0.45rem',
                          borderRadius: 4
                        }}>
                          {(simResultVal - resultVal) >= 0 ? `+${((simResultVal - resultVal) * 100).toFixed(1)}%` : `${((simResultVal - resultVal) * 100).toFixed(1)}%`}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.4rem', background: 'rgba(0,0,0,0.35)', padding: '1.5rem', borderRadius: 8, border: '1px solid rgba(245,237,224,0.1)' }}>
                {/* Cost Slider */}
                <div>
                  {(() => {
                    const simBounds = getFormatCostBounds(simFormat);
                    const effectiveCost = Math.max(simBounds.min, Math.min(simBounds.max, simCost));
                    return (
                      <>
                        <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600, marginBottom: '0.5rem' }}>
                          <span>Cost for Two (₹):</span>
                          <span style={{ color: '#c1df1f', fontFamily: 'monospace', fontSize: '1rem' }}>₹{effectiveCost.toLocaleString('en-IN')}</span>
                        </label>
                        <input 
                          type="range" 
                          min={simBounds.min} 
                          max={simBounds.max} 
                          step="50" 
                          value={effectiveCost} 
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            setSimCost(val);
                            runWhatIfSimulation(val, simOnline, simBooking, simVeg, simFormat);
                          }}
                          style={{ width: '100%', accentColor: '#c1df1f', cursor: 'pointer' }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(245,237,224,0.5)', marginTop: '0.3rem' }}>
                          <span>Min: ₹{simBounds.min}</span>
                          <span style={{ color: '#ae8e1c', fontWeight: 600 }}>Empirical {simFormat} Range</span>
                          <span>Max: ₹{simBounds.max}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Format Select */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600, marginBottom: '0.5rem' }}>
                    Restaurant Format:
                  </label>
                  <select 
                    value={simFormat} 
                    onChange={(e) => {
                      const newFormat = e.target.value;
                      setSimFormat(newFormat);
                      const bounds = getFormatCostBounds(newFormat);
                      const clampedCost = Math.max(bounds.min, Math.min(bounds.max, simCost));
                      setSimCost(clampedCost);
                      const effectiveBooking = isNonBookingFormat(newFormat) ? 'No' : simBooking;
                      if (isNonBookingFormat(newFormat)) setSimBooking('No');
                      runWhatIfSimulation(clampedCost, simOnline, effectiveBooking, simVeg, newFormat);
                    }}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.6)', color: '#f5ede0', border: '1px solid rgba(174,142,28,0.4)', borderRadius: 4, padding: '0.5rem 0.8rem', fontSize: '0.9rem' }}
                  >
                    {metaRestTypes.map((r) => (
                      <option key={r} value={r} style={{ background: '#30080d', color: '#f5ede0' }}>{r}</option>
                    ))}
                  </select>
                </div>

                {/* Table Booking Toggle */}
                <div>
                  {isNonBookingFormat(simFormat) ? (
                    <>
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600, marginBottom: '0.5rem' }}>
                        <span>Table Booking Option:</span>
                        <span style={{ fontSize: '0.7rem', color: '#ae8e1c', background: 'rgba(174,142,28,0.15)', padding: '0.15rem 0.45rem', borderRadius: 4, border: '1px solid rgba(174,142,28,0.3)' }}>
                          🔒 N/A for Counter Formats
                        </span>
                      </label>
                      <div className="tog-row">
                        <button className="tog" disabled style={{ opacity: 0.4, cursor: 'not-allowed' }}>Yes</button>
                        <button className="tog active" disabled style={{ background: '#c1df1f', color: '#000', fontWeight: 700, borderColor: '#c1df1f', cursor: 'not-allowed' }}>No</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <label style={{ display: 'block', fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600, marginBottom: '0.5rem' }}>
                        Table Booking Option:
                      </label>
                      <div className="tog-row">
                        <button 
                          className={`tog ${simBooking === 'Yes' ? 'active' : ''}`} 
                          style={simBooking === 'Yes' ? { background: '#c1df1f', color: '#000', fontWeight: 700, borderColor: '#c1df1f' } : {}}
                          onClick={() => { setSimBooking('Yes'); runWhatIfSimulation(simCost, simOnline, 'Yes', simVeg, simFormat); }}
                        >
                          Yes
                        </button>
                        <button 
                          className={`tog ${simBooking === 'No' ? 'active' : ''}`} 
                          style={simBooking === 'No' ? { background: '#c1df1f', color: '#000', fontWeight: 700, borderColor: '#c1df1f' } : {}}
                          onClick={() => { setSimBooking('No'); runWhatIfSimulation(simCost, simOnline, 'No', simVeg, simFormat); }}
                        >
                          No
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Online Order Toggle */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.88rem', color: '#f5ede0', fontWeight: 600, marginBottom: '0.5rem' }}>
                    Online Ordering:
                  </label>
                  <div className="tog-row">
                    <button 
                      className={`tog ${simOnline === 'Yes' ? 'active' : ''}`} 
                      style={simOnline === 'Yes' ? { background: '#c1df1f', color: '#000', fontWeight: 700, borderColor: '#c1df1f' } : {}}
                      onClick={() => { setSimOnline('Yes'); runWhatIfSimulation(simCost, 'Yes', simBooking, simVeg, simFormat); }}
                    >
                      Yes
                    </button>
                    <button 
                      className={`tog ${simOnline === 'No' ? 'active' : ''}`} 
                      style={simOnline === 'No' ? { background: '#c1df1f', color: '#000', fontWeight: 700, borderColor: '#c1df1f' } : {}}
                      onClick={() => { setSimOnline('No'); runWhatIfSimulation(simCost, 'No', simBooking, simVeg, simFormat); }}
                    >
                      No
                    </button>
                  </div>
                </div>
              </div>

              {simPlausibility !== "typical" && (
                <div style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#ffd700', background: 'rgba(174,142,28,0.14)', padding: '0.65rem 1rem', borderRadius: 4, border: '1px solid rgba(174,142,28,0.35)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>💡</span>
                  <div>
                    Simulated pairing ({primaryCuisine} + {simFormat}) represents an innovative {simPlausibility === "unseen" ? "pioneering blue-ocean concept" : "specialized niche pairing"} — feasibility score is stabilized using regional market priors.
                  </div>
                </div>
              )}

              {simResultVal !== null && resultVal !== null && (
                <div style={{ marginTop: '0.8rem', fontSize: '0.83rem', color: 'rgba(245,237,224,0.85)', background: 'rgba(0,0,0,0.4)', padding: '0.6rem 1.1rem', borderRadius: 4, border: '1px solid rgba(174,142,28,0.3)', lineHeight: 1.6 }}>
                  💡 <strong>Model Rationale:</strong> {
                    simFormat !== restType
                      ? `Format Shift: Transitioning from ${restType} to ${simFormat} changes the operational business model. ${
                          simFormat.includes('Pub') || simFormat.includes('Bar') || simFormat.includes('Lounge') || simFormat.includes('Microbrewery')
                            ? `Pubs & Lounges enjoy high-margin beverage spend (70%+ gross margin) and higher entry barriers, yielding higher baseline survival odds than low-margin counter joints.`
                            : simFormat.includes('Quick Bites') || simFormat.includes('Takeaway')
                            ? `Quick Service formats face heavy competition & margin pressure at low price points, requiring high volume to sustain operations.`
                            : `Model re-assesses baseline survival rates for ${simFormat} across historical Tier-1 data.`
                        }`
                      : isNonBookingFormat(simFormat) && simOnline === 'Yes'
                      ? `For Quick Service formats like ${simFormat}, online delivery is a key growth channel (+18% empirical success boost). Table booking is non-applicable for counter joints.`
                      : simOnline === 'No' && (simFormat === 'Fine Dining' || simFormat === 'Casual Dining')
                      ? `For ${simFormat} (${primaryCuisine}), dine-in exclusivity (+2.1%) historically outperforms online delivery channels due to higher margin retention and food quality preservation.`
                      : simBooking === 'Yes' && (simResultVal > resultVal)
                      ? `Enabling table booking increases feasibility score by providing guaranteed cover bookings.`
                      : `Counterfactual prediction re-evaluated live across Random Forest decision trees.`
                  }
                </div>
              )}
            </div>

            {/* ACTION PLAYBOOK */}
            <div className="playbook-section reveal in">
               <div className="playbook-left">
                  <div className="playbook-eyebrow">Action plan</div>
                  <div className="playbook-title">YOUR PLAYBOOK</div>
                  <div className="playbook-subtitle">Three targeted moves to improve your restaurant's success probability, ranked by impact.</div>
               </div>
               <div className="playbook-right">
                  <div className="tip-row show">
                     <div className="tip-num">01</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Optimize your reach channels</div>
                        <div className="tip-desc">
                          {online === 'Yes' 
                            ? `Online ordering is enabled for ₹${cost || '0'} cost tier in ${loc}, ${city}. Delivery expands reach beyond foot traffic.` 
                            : `Consider enabling online delivery in ${loc}, ${city}. Delivery channels significantly expand market reach.`}
                        </div>
                     </div>
                  </div>
                  <div className="tip-row show">
                     <div className="tip-num">02</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Defend against location competition</div>
                        <div className="tip-desc">
                          {marketContext 
                            ? `You face ${marketContext.price_bracket_competition} price-tier competitors in ${loc}, ${city}. Your signature ${primaryCuisine} items must be actively promoted.` 
                            : `Ensure your pricing matches competitor benchmarks in ${loc}.`}
                        </div>
                     </div>
                  </div>
                  <div className="tip-row show">
                     <div className="tip-num">03</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Leverage customer insights</div>
                        <div className="tip-desc">Track signature dish sales and adapt menu pricing quarterly to stay ahead of local trends in {city}.</div>
                     </div>
                  </div>
               </div>
            </div>
            
            {/* VERDICT FOOTER */}
            <div className="verdict-footer reveal in">
               <div className="vf-left" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem,4vw,3.5rem)', color: 'var(--cream)' }}>
                  <span style={{ color: '#c1df1f' }}>{name || "YOUR RESTAURANT"}</span> — the data has spoken.
               </div>
               <div className="vf-right">
                  <button className="share-btn" onClick={() => window.print()}>EXPORT REPORT 📄</button>
               </div>
            </div>

            {renderMasterFooter()}
          </div>
        )}
      </div>
    </>
  );
}
