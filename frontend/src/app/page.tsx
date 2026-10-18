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
  const [showTechnicalShap, setShowTechnicalShap] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [recommendedScenario, setRecommendedScenario] = useState<{
    format: string;
    cost: number;
    online: string;
    booking: string;
    score: number;
  } | null>(null);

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

         // Evaluate candidate formats to find the best scenario for this concept
         let bestScen = {
           format: restType,
           cost: parseFloat(cost) || 600,
           online: online,
           booking: booking,
           score: prob
         };

         const candidateFormats = ['Casual Dining', 'Quick Bites', 'Cafe', 'Fine Dining', 'Pub', 'Dhaba'];
         for (const fmt of candidateFormats) {
           if (fmt === restType) continue;
           try {
             const bounds = getFormatCostBounds(fmt);
             const candidateCost = Math.max(bounds.min, Math.min(bounds.max, parseFloat(cost) || 600));
             const effectiveBooking = isNonBookingFormat(fmt) ? 'No' : 'Yes';
             const candRes = await fetch("http://127.0.0.1:8000/predict", {
               method: "POST",
               headers: { "Content-Type": "application/json" },
               body: JSON.stringify({
                 city: city,
                 location: loc,
                 primary_cuisine: primaryCuisine,
                 cost_for_two: candidateCost,
                 online_order: 'Yes',
                 book_table: effectiveBooking,
                 is_pure_veg: isPureVeg === 'Yes' ? 1 : 0,
                 cuisines: cuisines || primaryCuisine,
                 rest_type: fmt
               }),
             });
             const candData = await candRes.json();
             const candProb = candData.success_probability !== undefined ? candData.success_probability : candData.probability;
             if (candProb !== undefined && candProb > bestScen.score) {
               bestScen = {
                 format: fmt,
                 cost: candidateCost,
                 online: 'Yes',
                 booking: effectiveBooking,
                 score: candProb
               };
             }
           } catch (e) {
             console.error("Error evaluating candidate format", e);
           }
         }
         setRecommendedScenario(bestScen);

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

        {/* FULL SCREEN DEDICATED RESULTS PAGE — EXECUTIVE RESTAURANT VIABILITY REPORT */}
        {!loading && resultVal !== null && (
          <div id="result-page" style={{ display: 'block', position: 'absolute', top: 0, left: 0, width: '100%', minHeight: '100vh', background: 'var(--c1)', zIndex: 10, paddingTop: '4.5rem' }}>
            <div style={{ padding: '0.8rem 3.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(174,142,28,0.15)', background: 'rgba(35,8,14,0.7)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem', fontWeight: 700, color: '#c1df1f', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                <span>📊</span> RESTAURANT VIABILITY REPORT • {name || "PROPOSED RESTAURANT"}
              </div>
              <div className="res-date" style={{ fontFamily: 'var(--ff-mono)', fontSize: '0.72rem', letterSpacing: '0.1em', color: 'rgba(245,237,224,0.5)' }}>
                REPORT GENERATED: {new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'}).toUpperCase()}
              </div>
            </div>

            {/* SECTION 1: THE DECISION & EXECUTIVE VERDICT */}
            <div className="reveal in" style={{ margin: '2rem 3rem', background: 'linear-gradient(135deg, rgba(60, 10, 20, 0.9) 0%, rgba(30, 6, 12, 0.95) 100%)', border: `2px solid ${scoreCol}`, borderRadius: '12px', padding: '2.2rem', boxShadow: `0 8px 32px ${scoreCol}25` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '2rem' }}>
                <div style={{ flex: '1 1 500px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: resultScore >= 70 ? 'rgba(193,223,31,0.15)' : resultScore >= 45 ? 'rgba(174,142,28,0.2)' : 'rgba(255,107,107,0.2)', color: scoreCol, padding: '0.4rem 1rem', borderRadius: '20px', fontWeight: 800, fontSize: '0.9rem', border: `1px solid ${scoreCol}50`, marginBottom: '1.2rem', letterSpacing: '0.05em' }}>
                    <span>{resultScore >= 70 ? '🟢 HIGH VIABILITY' : resultScore >= 45 ? '🟠 MODERATE RISK / CAUTION' : '⚠️ HIGH RISK'}</span>
                  </div>

                  <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2.2rem, 4vw, 3.2rem)', color: '#f5ede0', margin: '0 0 0.5rem 0', lineHeight: 1.1 }}>
                    {resultScore}% <span style={{ fontSize: '0.6em', color: 'rgba(245,237,224,0.7)', textTransform: 'uppercase', fontFamily: 'var(--font-body)', fontWeight: 400 }}>Estimated Viability</span>
                  </h1>
                  <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.5)', fontFamily: 'var(--ff-mono)', marginBottom: '1.5rem' }}>
                    Model-estimated likelihood of meeting the historical success definition used during training.
                  </div>

                  <div style={{ background: 'rgba(0,0,0,0.4)', borderLeft: `4px solid ${scoreCol}`, padding: '1rem 1.4rem', borderRadius: '0 8px 8px 0', marginBottom: '1.8rem' }}>
                    <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ae8e1c', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '0.3rem' }}>Our Assessment</div>
                    <div style={{ fontSize: '1.15rem', color: '#f5ede0', fontWeight: 700, lineHeight: 1.4 }}>
                      {resultScore >= 70 
                        ? `We recommend proceeding with launch planning for ${name || "this restaurant"}. Strategic location and concept metrics show strong market alignment.` 
                        : resultScore >= 45 
                        ? `This concept shows potential, but we recommend strategic adjustments to pricing or format before signing a lease.` 
                        : `We would not recommend launching this exact concept without modification.`}
                    </div>
                  </div>

                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: '#ae8e1c', letterSpacing: '0.05em', marginBottom: '0.8rem' }}>
                    WHY THIS VERDICT?
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: resultScore >= 45 ? '#c1df1f' : '#ff6b6b' }}>
                        {resultScore >= 70 ? '🟢 Strong Concept Fit' : '⚠️ Concept-Market Alignment'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.3rem', lineHeight: 1.4 }}>
                        {primaryCuisine} in a {restType} format has {conceptPlausibility === 'unseen' ? 'limited direct historical precedent in training data' : 'specific operational baseline requirements'}.
                      </div>
                    </div>

                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: (marketContext?.location_avg_success_rate || 0.5) >= 0.5 ? '#c1df1f' : '#ff6b6b' }}>
                        {(marketContext?.location_avg_success_rate || 0.5) >= 0.5 ? '🟢 Favorable Neighborhood' : '⚠️ Neighborhood Headwinds'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.3rem', lineHeight: 1.4 }}>
                        {loc} has a {(marketContext?.location_avg_success_rate ? marketContext.location_avg_success_rate * 100 : 54.1).toFixed(1)}% historical success baseline — { (marketContext?.location_avg_success_rate || 0.5) >= 0.5 ? 'location is not the primary bottleneck' : 'location requires strong differentiation' }.
                      </div>
                    </div>

                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: online === 'Yes' ? '#c1df1f' : '#ae8e1c' }}>
                        {online === 'Yes' ? '🟢 Delivery Reach Active' : '🟠 Off-Premise Growth'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.3rem', lineHeight: 1.4 }}>
                        {online === 'Yes' ? 'Online ordering expands reach beyond physical foot traffic.' : 'Enabling delivery could capture valuable additional customer volume.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* SCORE DIAL & CONCEPT QUICK CARDS */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.2rem', minWidth: 220 }}>
                  <div className="score-dial-wrap" style={{ transform: 'scale(1.15)' }}>
                    <svg className="score-svg" width="180" height="180" viewBox="0 0 200 200">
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

                  <div style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 8, padding: '0.85rem 1rem', fontSize: '0.82rem' }}>
                    <div style={{ color: '#ae8e1c', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.7rem', marginBottom: '0.4rem', letterSpacing: '0.05em' }}>Inputs Evaluated</div>
                    <div style={{ color: '#f5ede0', fontWeight: 600 }}>🍽️ {primaryCuisine}</div>
                    <div style={{ color: 'rgba(245,237,224,0.7)', marginTop: '0.15rem' }}>🏪 {restType}</div>
                    <div style={{ color: 'rgba(245,237,224,0.7)', marginTop: '0.15rem' }}>📍 {loc}, {city}</div>
                    <div style={{ color: '#c1df1f', fontWeight: 700, marginTop: '0.15rem' }}>💰 ₹{cost} for two</div>
                  </div>
                </div>
              </div>

              {conceptPlausibility !== "typical" && (
                <div style={{
                  marginTop: '1.8rem',
                  padding: '1rem 1.4rem',
                  background: conceptPlausibility === "unseen" ? 'rgba(174, 142, 28, 0.15)' : 'rgba(193, 223, 31, 0.12)',
                  border: conceptPlausibility === "unseen" ? '1px solid rgba(174, 142, 28, 0.45)' : '1px solid rgba(193, 223, 31, 0.4)',
                  borderRadius: '8px',
                  color: conceptPlausibility === "unseen" ? '#ffd700' : '#c1df1f',
                  fontSize: '0.88rem',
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
            </div>

            {/* DECISION BREAKDOWN TABLE: YOUR CONCEPT AT A GLANCE */}
            <div className="reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 10, padding: '1.8rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#f5ede0', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>
                📋 YOUR CONCEPT AT A GLANCE (DECISION MATRIX)
              </div>
              <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.7)', marginBottom: '1.2rem' }}>
                Executive assessment breakdown across key operational and strategic dimensions:
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'rgba(0,0,0,0.5)', borderBottom: '2px solid rgba(174,142,28,0.3)', color: '#ae8e1c', fontFamily: 'var(--font-display)', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '0.85rem 1rem' }}>Dimension</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Assessment</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Business Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>📍 Location ({loc})</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: (marketContext?.location_avg_success_rate || 0.5) >= 0.55 ? '#c1df1f' : (marketContext?.location_avg_success_rate || 0.5) >= 0.45 ? '#ffd700' : '#ff6b6b', fontWeight: 700 }}>
                          {(marketContext?.location_avg_success_rate || 0.5) >= 0.55 ? '🟢 Favorable' : (marketContext?.location_avg_success_rate || 0.5) >= 0.45 ? '🟡 Moderate' : '🔴 Challenging'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        Neighborhood baseline success is {(marketContext?.location_avg_success_rate ? marketContext.location_avg_success_rate * 100 : 54.1).toFixed(1)}%. Location is not the main bottleneck.
                      </td>
                    </tr>

                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)', background: 'rgba(0,0,0,0.15)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>🍽️ Cuisine ({primaryCuisine})</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: (marketContext?.cuisine_avg_success_rate || 0.5) >= 0.55 ? '#c1df1f' : (marketContext?.cuisine_avg_success_rate || 0.5) >= 0.45 ? '#ffd700' : '#ff6b6b', fontWeight: 700 }}>
                          {(marketContext?.cuisine_avg_success_rate || 0.5) >= 0.55 ? '🟢 Strong Demand' : (marketContext?.cuisine_avg_success_rate || 0.5) >= 0.45 ? '🟡 Moderate' : '🔴 Niche Demand'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        Historical category demand baseline in {city} is {(marketContext?.cuisine_avg_success_rate ? marketContext.cuisine_avg_success_rate * 100 : 50).toFixed(1)}%.
                      </td>
                    </tr>

                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>🏪 Format ({restType})</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: (shapValues['rest_type_enc'] || 0) >= 0 ? '#c1df1f' : '#ff6b6b', fontWeight: 700 }}>
                          {(shapValues['rest_type_enc'] || 0) >= 0 ? '🟢 Strong Fit' : '🔴 Weak Fit'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        {(shapValues['rest_type_enc'] || 0) >= 0 
                          ? `${restType} format is well supported in empirical market data.`
                          : `The selected ${restType} format is less strongly associated with successful outcomes in available data.`}
                      </td>
                    </tr>

                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)', background: 'rgba(0,0,0,0.15)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>💰 Price (₹{cost} for 2)</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: (shapValues['cost_log'] || 0) >= 0 ? '#c1df1f' : '#ffd700', fontWeight: 700 }}>
                          {(shapValues['cost_log'] || 0) >= 0 ? '🟢 Well Positioned' : '🟠 Caution'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        {(shapValues['cost_log'] || 0) >= 0 
                          ? `₹${cost} price tier aligns with consumer willingness to spend.`
                          : `₹${cost} cost tier places the concept in a price segment with weaker historical performance.`}
                      </td>
                    </tr>

                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>👥 Competition Density</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: (liveCompetition?.live_competitor_count || marketContext?.price_bracket_competition || 0) <= 5 ? '#c1df1f' : '#ffd700', fontWeight: 700 }}>
                          {(liveCompetition?.live_competitor_count || marketContext?.price_bracket_competition || 0) <= 5 ? '🟢 Low Density' : '🟠 Moderate'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        {liveCompetition?.live_competitor_count || marketContext?.price_bracket_competition || 7} competitors in catchment. Market is competitive, but not saturated.
                      </td>
                    </tr>

                    <tr style={{ borderBottom: '1px solid rgba(245,237,224,0.1)', background: 'rgba(0,0,0,0.15)' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>📦 Delivery Channel</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: online === 'Yes' ? '#c1df1f' : '#ff6b6b', fontWeight: 700 }}>
                          {online === 'Yes' ? '🟢 Positive' : '🔴 Missing Channel'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        {online === 'Yes' ? 'Online ordering provides critical off-premise sales reach.' : 'Dine-in only restricts customer acquisition volume.'}
                      </td>
                    </tr>

                    <tr>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f5ede0' }}>🧩 Concept Originality</td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ color: conceptPlausibility === 'unseen' ? '#c1df1f' : '#ffd700', fontWeight: 700 }}>
                          {conceptPlausibility === 'unseen' ? '🟢 High (Pioneering)' : conceptPlausibility === 'rare' ? '🟡 Niche Market' : '🔵 Standard'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: 'rgba(245,237,224,0.85)' }}>
                        {conceptPlausibility === 'unseen' ? 'High differentiation opportunity, but limited historical precedent.' : 'Established concept with direct benchmark data.'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* SECTION 2: WHY IS THE SCORE AT THIS LEVEL? (HUMAN TRANSLATED FACTORS) */}
            <div className="reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 10, padding: '1.8rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#f5ede0', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>
                🔍 WHY IS THE SCORE AT THIS LEVEL?
              </div>
              <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.7)', marginBottom: '1.5rem' }}>
                Empirical feature attributions translated into plain-English business drivers:
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
                {/* Hurting Factors */}
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#ff6b6b', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>🔴</span> Biggest Factors Hurting Viability
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {shapList.filter(s => s.impact < 0).map((item) => (
                      <div key={item.feature} style={{ background: 'rgba(255,107,107,0.08)', border: '1px solid rgba(255,107,107,0.25)', borderRadius: 6, padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ fontWeight: 700, color: '#f5ede0', fontSize: '0.92rem' }}>{item.name}</div>
                          <div style={{ background: 'rgba(255,107,107,0.2)', color: '#ff6b6b', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: 4, fontSize: '0.85rem' }}>
                            {item.impact} pts
                          </div>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.3rem', lineHeight: 1.4 }}>
                          {item.feature === 'rest_type_enc'
                            ? `The selected ${restType} format is less strongly associated with successful outcomes in available data.`
                            : item.feature === 'cost_log'
                            ? `₹${cost} for two places the concept in a price segment with weaker historical performance.`
                            : item.feature === 'cuisine_format_pair_success_rate'
                            ? `The combination of ${primaryCuisine} cuisine and ${restType} format has limited historical precedent.`
                            : item.feature === 'price_bracket_competition'
                            ? `High competitor density in the ₹${cost} price tier creates local saturation pressure.`
                            : `Pulls down estimated success probability based on historical training data.`}
                        </div>
                      </div>
                    ))}
                    {shapList.filter(s => s.impact < 0).length === 0 && (
                      <div style={{ fontSize: '0.85rem', color: 'rgba(245,237,224,0.6)', fontStyle: 'italic' }}>No major negative attribution factors identified.</div>
                    )}
                  </div>
                </div>

                {/* Helping Factors */}
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#c1df1f', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>🟢</span> Biggest Factors Helping Viability
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {shapList.filter(s => s.impact > 0).map((item) => (
                      <div key={item.feature} style={{ background: 'rgba(193,223,31,0.08)', border: '1px solid rgba(193,223,31,0.25)', borderRadius: 6, padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ fontWeight: 700, color: '#f5ede0', fontSize: '0.92rem' }}>{item.name}</div>
                          <div style={{ background: 'rgba(193,223,31,0.2)', color: '#c1df1f', fontWeight: 800, padding: '0.15rem 0.5rem', borderRadius: 4, fontSize: '0.85rem' }}>
                            +{item.impact} pts
                          </div>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.3rem', lineHeight: 1.4 }}>
                          {item.feature === 'location_avg_success_rate'
                            ? `${loc} has a favorable historical restaurant success baseline (${(marketContext?.location_avg_success_rate ? marketContext.location_avg_success_rate * 100 : 54.1).toFixed(1)}%).`
                            : item.feature === 'cuisine_avg_success_rate'
                            ? `${primaryCuisine} cuisine shows positive historical demand signals in ${city}.`
                            : item.feature === 'online_order_yes'
                            ? `Online ordering provides an essential secondary customer acquisition channel.`
                            : item.feature === 'rest_type_enc'
                            ? `${restType} format demonstrates strong historical survival rates in this market.`
                            : `Positively reinforces estimated viability.`}
                        </div>
                      </div>
                    ))}
                    {shapList.filter(s => s.impact > 0).length === 0 && (
                      <div style={{ fontSize: '0.85rem', color: 'rgba(245,237,224,0.6)', fontStyle: 'italic' }}>No major positive attribution factors identified.</div>
                    )}
                  </div>
                </div>
              </div>

              {/* COLLAPSIBLE TECHNICAL SHAP ATTRIBUTION */}
              <div style={{ marginTop: '1.8rem', borderTop: '1px solid rgba(174,142,28,0.2)', paddingTop: '1.2rem' }}>
                <button 
                  onClick={() => setShowTechnicalShap(!showTechnicalShap)}
                  style={{ background: 'rgba(0,0,0,0.5)', color: '#ae8e1c', border: '1px solid rgba(174,142,28,0.4)', borderRadius: 4, padding: '0.55rem 1.2rem', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <span>📊</span> {showTechnicalShap ? 'Hide Technical Model Attribution (SHAP Codes)' : 'View Detailed Technical Model Attribution (SHAP Codes)'}
                </button>

                {showTechnicalShap && (
                  <div style={{ marginTop: '1rem', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 6, padding: '1.2rem' }}>
                    <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.7)', marginBottom: '0.8rem' }}>
                      Baseline expectation (global prior): <strong>{baseValue.toFixed(1)}%</strong>. Raw feature contribution breakdown:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
                      {shapList.map((item) => (
                        <div key={item.feature} style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(245,237,224,0.1)', padding: '0.6rem 0.85rem', borderRadius: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontSize: '0.8rem', color: '#f5ede0', fontWeight: 600 }}>{item.name}</div>
                            <div style={{ fontSize: '0.7rem', color: 'rgba(245,237,224,0.4)', fontFamily: 'monospace' }}>{item.feature}</div>
                          </div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: item.impact >= 0 ? '#c1df1f' : '#ff6b6b' }}>
                            {item.impact >= 0 ? `+${item.impact}%` : `${item.impact}%`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* SECTION 3: YOUR MARKET & COMPETITIVE LANDSCAPE */}
            <div className="reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 10, padding: '1.8rem' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#f5ede0', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.3rem' }}>
                🗺️ YOUR MARKET & COMPETITIVE LANDSCAPE
              </div>
              <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.7)', marginBottom: '1.5rem' }}>
                Catchment intelligence and active nearby competition benchmarks:
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.2rem', marginBottom: '1.5rem' }}>
                <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 8, padding: '1.2rem' }}>
                  <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ae8e1c', fontWeight: 700, letterSpacing: '0.05em' }}>📍 Neighborhood Context</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#f5ede0', marginTop: '0.3rem' }}>
                    {(marketContext?.location_avg_success_rate ? marketContext.location_avg_success_rate * 100 : 54.1).toFixed(1)}% Historical Success
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.5rem', lineHeight: 1.5 }}>
                    This neighborhood is <strong>not the primary reason</strong> for score restrictions. The main concern is format-concept positioning.
                  </div>
                </div>

                <div style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(174,142,28,0.3)', borderRadius: 8, padding: '1.2rem' }}>
                  <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ae8e1c', fontWeight: 700, letterSpacing: '0.05em' }}>👥 Competition Density</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#f5ede0', marginTop: '0.3rem' }}>
                    {liveCompetition?.live_competitor_count || marketContext?.price_bracket_competition || 7} Nearby Competitors
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'rgba(245,237,224,0.75)', marginTop: '0.5rem', lineHeight: 1.5 }}>
                    There are {liveCompetition?.live_competitor_count || marketContext?.price_bracket_competition || 7} active restaurants competing for the same broad customer segment. The market is competitive, but not saturated.
                  </div>
                </div>
              </div>

              {/* Leaflet Catchment Map */}
              {liveCompetition?.center_coords && (
                <div id="catchment-map" style={{ marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                    <div style={{ fontSize: '0.9rem', color: '#c1df1f', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      📍 1.5km Geospatial Catchment Map ({loc}, {city})
                    </div>
                  </div>
                  <div id="leaflet-competitor-map" style={{ width: '100%', height: '380px', borderRadius: '6px', border: '1px solid rgba(245,237,224,0.15)', overflow: 'hidden' }}></div>
                </div>
              )}

              {/* Notable Competitors Table */}
              {liveCompetition?.competitors_places && liveCompetition.competitors_places.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.9rem', color: '#ae8e1c', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.8rem' }}>
                    Notable Competitors in Catchment
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(0,0,0,0.5)', borderBottom: '1px solid rgba(174,142,28,0.3)', color: '#ae8e1c' }}>
                          <th style={{ padding: '0.6rem 0.8rem' }}>Restaurant</th>
                          <th style={{ padding: '0.6rem 0.8rem' }}>Rating</th>
                          <th style={{ padding: '0.6rem 0.8rem' }}>Reviews</th>
                          <th style={{ padding: '0.6rem 0.8rem' }}>Address</th>
                          <th style={{ padding: '0.6rem 0.8rem' }}>Why It Matters</th>
                        </tr>
                      </thead>
                      <tbody>
                        {liveCompetition.competitors_places.slice(0, 6).map((comp, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid rgba(245,237,224,0.08)', background: idx % 2 === 0 ? 'rgba(0,0,0,0.2)' : 'transparent' }}>
                            <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700, color: '#f5ede0' }}>{comp.name}</td>
                            <td style={{ padding: '0.6rem 0.8rem', color: '#ffd700', fontWeight: 700 }}>★ {comp.rating}</td>
                            <td style={{ padding: '0.6rem 0.8rem', color: 'rgba(245,237,224,0.7)' }}>{comp.user_ratings_total}</td>
                            <td style={{ padding: '0.6rem 0.8rem', color: 'rgba(245,237,224,0.6)', fontSize: '0.78rem' }}>{comp.address}</td>
                            <td style={{ padding: '0.6rem 0.8rem', color: '#c1df1f', fontSize: '0.8rem', fontWeight: 600 }}>
                              {idx === 0 ? 'Direct Segment Competitor' : idx === 1 ? 'High Review Volume Anchor' : 'Catchment Peer'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 4: HOW TO IMPROVE YOUR CONCEPT (RECOMMENDED SCENARIOS & WHAT-IF SIMULATOR) */}
            <div id="whatif-simulator" className="reveal in" style={{ margin: '2.5rem 3rem', background: 'rgba(20,8,12,0.9)', border: '2px solid rgba(193,223,31,0.5)', borderRadius: 12, padding: '2.2rem', boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', color: '#c1df1f', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                ⚡ HOW SHOULD YOU IMPROVE YOUR CONCEPT?
              </div>
              <div style={{ fontSize: '0.88rem', color: 'rgba(245,237,224,0.75)', marginBottom: '1.8rem' }}>
                Counterfactual scenario recommendations derived directly from Random Forest model decision paths:
              </div>

              {/* RECOMMENDED SCENARIO COMPARISON BOX */}
              {(() => {
                const isSimModified = simFormat !== restType || simCost !== parseFloat(cost) || simOnline !== online;
                const displayFmt = isSimModified ? simFormat : (recommendedScenario ? recommendedScenario.format : simFormat);
                const displayCost = isSimModified ? simCost : (recommendedScenario ? recommendedScenario.cost : simCost);
                const displayScore = isSimModified 
                  ? Math.round((simResultVal !== null ? simResultVal : resultVal) * 100) 
                  : (recommendedScenario ? Math.round(recommendedScenario.score * 100) : resultScore);
                const diffPts = displayScore - resultScore;

                return (
                  <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(193,223,31,0.3)', borderRadius: 10, padding: '1.5rem', marginBottom: '2rem' }}>
                    <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', color: '#ae8e1c', fontWeight: 700, letterSpacing: '0.05em', marginBottom: '1rem' }}>
                      🏆 BEST VERSION OF YOUR CONCEPT
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', alignItems: 'center' }}>
                      <div style={{ background: 'rgba(255,107,107,0.08)', border: '1px solid rgba(255,107,107,0.3)', padding: '1.2rem', borderRadius: 8 }}>
                        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ff6b6b', fontWeight: 700 }}>Current Concept</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f5ede0', marginTop: '0.3rem' }}>{primaryCuisine} + {restType} + ₹{cost}</div>
                        <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#ff6b6b', marginTop: '0.4rem' }}>{resultScore}% Viability</div>
                      </div>

                      <div style={{ textAlign: 'center', color: '#c1df1f', fontWeight: 800, fontSize: '1.8rem' }}>➔</div>

                      <div style={{ background: 'rgba(193,223,31,0.12)', border: '1px solid rgba(193,223,31,0.4)', padding: '1.2rem', borderRadius: 8 }}>
                        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#c1df1f', fontWeight: 700 }}>Recommended Scenario</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f5ede0', marginTop: '0.3rem' }}>
                          {primaryCuisine} + {displayFmt} + ₹{displayCost} + Delivery
                        </div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', marginTop: '0.4rem' }}>
                          <span style={{ fontSize: '1.8rem', fontWeight: 800, color: '#c1df1f' }}>
                            {displayScore}% Viability
                          </span>
                          <span style={{ background: diffPts >= 0 ? 'rgba(193,223,31,0.2)' : 'rgba(255,107,107,0.2)', color: diffPts >= 0 ? '#c1df1f' : '#ff6b6b', padding: '0.2rem 0.6rem', borderRadius: 4, fontWeight: 700, fontSize: '0.9rem' }}>
                            {diffPts >= 0 ? `+${diffPts} pts` : `${diffPts} pts`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: '1.2rem', background: 'rgba(193,223,31,0.08)', border: '1px solid rgba(193,223,31,0.3)', padding: '1.1rem 1.3rem', borderRadius: 8, fontSize: '0.88rem', color: '#f5ede0', lineHeight: 1.6 }}>
                      <div style={{ color: '#c1df1f', fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>💡</span> WHY {displayFmt.toUpperCase()} OUTPERFORMS {restType.toUpperCase()} ({diffPts >= 0 ? `+${diffPts} PTS LIFT` : `${diffPts} PTS`})
                      </div>
                      
                      <div style={{ fontSize: '0.85rem', color: 'rgba(245,237,224,0.85)', marginBottom: '0.8rem' }}>
                        {displayFmt !== restType
                          ? `Transitioning from ${restType} to ${displayFmt} fundamentally restructures the operational model and market positioning for ${primaryCuisine} in ${loc}:`
                          : `Your selected ${restType} format is already optimal for ${primaryCuisine} in ${loc}. Operational focus should center on pricing execution and menu differentiation.`}
                      </div>

                      {displayFmt !== restType && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                          <div style={{ background: 'rgba(0,0,0,0.35)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                            <div style={{ fontWeight: 700, color: '#ffd700', fontSize: '0.85rem', marginBottom: '0.2rem' }}>1. Cuisine × Format Compatibility</div>
                            <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', lineHeight: 1.4 }}>
                              {primaryCuisine} offerings rely on sit-down dining and full meal covers. Historical Tier-1 dataset benchmarks show significantly higher customer retention and baseline survival rates for {displayFmt} than counter/bakery joints.
                            </div>
                          </div>

                          <div style={{ background: 'rgba(0,0,0,0.35)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                            <div style={{ fontWeight: 700, color: '#ffd700', fontSize: '0.85rem', marginBottom: '0.2rem' }}>2. Average Order Value & Unit Economics</div>
                            <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', lineHeight: 1.4 }}>
                              {displayFmt} supports a higher cost-per-two tier (₹{displayCost}), yielding healthier gross profit margins per table cover compared to low-margin counter formats.
                            </div>
                          </div>

                          <div style={{ background: 'rgba(0,0,0,0.35)', padding: '0.8rem 1rem', borderRadius: 6, border: '1px solid rgba(245,237,224,0.1)' }}>
                            <div style={{ fontWeight: 700, color: '#ffd700', fontSize: '0.85rem', marginBottom: '0.2rem' }}>3. Multi-Channel Revenue Capture</div>
                            <div style={{ fontSize: '0.8rem', color: 'rgba(245,237,224,0.75)', lineHeight: 1.4 }}>
                              {displayFmt} captures both high-margin dine-in table orders AND delivery orders, hedging against localized foot-traffic fluctuations in {loc}.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* LIVE SIMULATOR CONTROLS */}
              <div style={{ fontSize: '0.9rem', color: '#f5ede0', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' }}>
                🎛️ Interactive What-If Counterfactual Controls
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.4rem', background: 'rgba(0,0,0,0.4)', padding: '1.5rem', borderRadius: 8, border: '1px solid rgba(245,237,224,0.1)' }}>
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
            </div>

            {/* SECTION 5: YOUR RECOMMENDED ACTION PLAN */}
            <div className="playbook-section reveal in" style={{ margin: '2.5rem 3rem' }}>
               <div className="playbook-left">
                  <div className="playbook-eyebrow">Executive playbook</div>
                  <div className="playbook-title">YOUR RECOMMENDED CHANGES</div>
                  <div className="playbook-subtitle">Four prioritized, non-generic operational adjustments to maximize your restaurant's viability score.</div>
               </div>
               <div className="playbook-right">
                  <div className="tip-row show">
                     <div className="tip-num">01</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Change format to Quick Service / Casual Dining</div>
                        <div className="tip-desc">
                          {restType === 'Quick Bites' || restType === 'Casual Dining' 
                            ? `Maintain ${restType} format, as it fits the target pricing tier in ${loc}.` 
                            : `Transitioning from ${restType} to Quick Service / Cafe provides stronger historical survival rates for ${primaryCuisine} in this market.`}
                        </div>
                     </div>
                  </div>

                  <div className="tip-row show">
                     <div className="tip-num">02</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Reconsider pricing positioning</div>
                        <div className="tip-desc">
                          Target a cost per two of ₹{getFormatCostBounds(simFormat).min}–₹{getFormatCostBounds(simFormat).max} to align with customer spending willingness for {simFormat} concepts in {loc}.
                        </div>
                     </div>
                  </div>

                  <div className="tip-row show">
                     <div className="tip-num">03</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Differentiate from {liveCompetition?.live_competitor_count || 7} nearby competitors</div>
                        <div className="tip-desc">
                          The catchment has {liveCompetition?.live_competitor_count || 7} active competitors. Focus on signature {primaryCuisine} offerings rather than competing on price alone.
                        </div>
                     </div>
                  </div>

                  <div className="tip-row show">
                     <div className="tip-num">04</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Keep online delivery enabled & validate foot traffic</div>
                        <div className="tip-desc">
                          Online ordering expands your catchment radius beyond immediate foot traffic. Conduct foot-traffic validation on-site before finalizing lease terms in {loc}.
                        </div>
                     </div>
                  </div>
               </div>
            </div>

            {/* SECTION 6: TECHNICAL DETAILS & METHODOLOGY ACCORDION */}
            <div className="reveal in" style={{ margin: '2.5rem 3rem 4rem 3rem', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(174,142,28,0.25)', borderRadius: 10, padding: '1.5rem' }}>
              <button 
                onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                style={{ background: 'transparent', color: '#ae8e1c', border: 'none', cursor: 'pointer', fontSize: '0.95rem', fontWeight: 700, letterSpacing: '0.05em', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}
              >
                <span>🔬 TECHNICAL MODEL & LEAKAGE PREVENTION AUDIT</span>
                <span>{showTechnicalDetails ? '▲ Hide Audit Details' : '▼ Expand Audit Details'}</span>
              </button>

              {showTechnicalDetails && (
                <div style={{ marginTop: '1.2rem', borderTop: '1px solid rgba(174,142,28,0.2)', paddingTop: '1.2rem', fontSize: '0.85rem', color: 'rgba(245,237,224,0.8)', lineHeight: 1.6 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.2rem' }}>
                    <div>
                      <div style={{ color: '#c1df1f', fontWeight: 700, marginBottom: '0.4rem' }}>Zero Target-Leakage Guarantee</div>
                      <p>
                        All post-launch attributes (customer ratings, review volume, votes) are strictly excluded from the feature space. The model predicts pre-launch viability using only parameters available to an entrepreneur prior to opening.
                      </p>
                    </div>

                    <div>
                      <div style={{ color: '#c1df1f', fontWeight: 700, marginBottom: '0.4rem' }}>Feature Engineering & Interaction Encodings</div>
                      <p>
                        Includes 16 pre-launch features, featuring Bayesian Leave-One-Out target encoding for `price_bucket_x_format_success_rate` (ranked #1 feature importance at 26.53%) and smooth log-cost transforms.
                      </p>
                    </div>

                    <div>
                      <div style={{ color: '#c1df1f', fontWeight: 700, marginBottom: '0.4rem' }}>Geospatial & Spatial Intelligence</div>
                      <p>
                        Combines historical Tier-1 city training datasets with live Google Places TextSearch spatial catchment benchmarks (1.5km radius) for accurate local competition modeling.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            {/* VERDICT FOOTER */}
            <div className="verdict-footer reveal in">
               <div className="vf-left" style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem,4vw,3.5rem)', color: 'var(--cream)' }}>
                  <span style={{ color: '#c1df1f' }}>{name || "YOUR RESTAURANT"}</span> — executive decision ready.
               </div>
               <div className="vf-right">
                  <button className="share-btn" onClick={() => window.print()}>EXPORT EXECUTIVE REPORT 📄</button>
               </div>
            </div>

            {renderMasterFooter()}
          </div>
        )}
      </div>
    </>
  );
}
