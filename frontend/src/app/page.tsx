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

  useEffect(() => {
    fetch("http://127.0.0.1:8000/metadata")
      .then((res) => res.json())
      .then((data) => {
        if (data.cities) setMetaCities(data.cities);
        if (data.city_locations) setMetaCityLocations(data.city_locations);
        if (data.locations) setMetaLocations(data.locations);
        if (data.rest_types) setMetaRestTypes(data.rest_types);
        if (data.cuisines) setMetaCuisines(data.cuisines);
        
        const initialCity = data.cities && data.cities.length > 0 ? data.cities[0] : 'Bangalore';
        setCity(initialCity);
        
        const locs = data.city_locations && data.city_locations[initialCity] ? data.city_locations[initialCity] : data.locations || [];
        if (locs.length > 0) setLoc(locs[0]);

        if (data.rest_types?.length > 0) setRestType(data.rest_types[0]);
        if (data.cuisines?.length > 0) {
          setPrimaryCuisine(data.cuisines[0]);
          setCuisines(data.cuisines[0]);
        }
      })
      .catch((err) => console.error("Could not load metadata", err));
  }, []);

  // Update locations list when City changes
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

  const [featureContributions, setFeatureContributions] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const tickerItems = [
    'Multi-city coverage: Mumbai, Bangalore, Delhi NCR & more',
    'Zero target-leakage pre-launch AI model',
    '60% of restaurants fail in year one',
    'Location & market fit drive 50%+ of outcomes',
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

  const handlePredict = async () => {
    setErrorMsg('');
    setResultVal(null);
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
         if (data.market_context) setMarketContext(data.market_context);
         if (data.insights) setInsights(data.insights);
         if (data.feature_contributions) setFeatureContributions(data.feature_contributions);

         setTimeout(() => {
            const elm = document.getElementById("result-val-box");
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

  return (
    <>
      <nav>
        <div className="app-logo" onClick={() => setView('landing')}>Profit<span>Plate</span></div>
        <button onClick={() => setView('predictor')}>Try Predictor</button>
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

        <footer>
          <div className="app-logo">Profit<span>Plate</span></div>
          <p>© 2026 ProfitPlate. Multi-City AI Intelligence.</p>
        </footer>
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
                <label>Table booking *</label>
                <div className="tog-row">
                  <button className={`tog ${booking === 'Yes' ? 'active' : ''}`} onClick={() => setBooking('Yes')}>Yes</button>
                  <button className={`tog ${booking === 'No' ? 'active' : ''}`} onClick={() => setBooking('No')}>No</button>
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
                  onChange={(e) => setPrimaryCuisine(e.target.value)}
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

          {/* RESULTS DISPLAY */}
          {resultVal !== null && (
            <div id="result-val-box" className="form-card" style={{ marginTop: '3rem', backgroundColor: 'rgba(20, 5, 8, 0.95)', border: `2px solid ${isPromising ? '#c1df1f' : '#ff6b6b'}` }}>
              <div className="form-card-title" style={{ textAlign: 'center', fontSize: '1.4rem' }}>Predictive Feasibility Report</div>
              
              <div style={{ textAlign: 'center', margin: '1.5rem 0' }}>
                <div style={{ fontSize: '3.5rem', fontWeight: 900, color: isPromising ? '#c1df1f' : '#ff6b6b' }}>
                  {(resultVal * 100).toFixed(1)}%
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 600, color: isPromising ? '#c1df1f' : '#ff6b6b', marginTop: '0.5rem' }}>
                  {isPromising ? '✓ HIGH PROBABILITY PRE-LAUNCH CONCEPT' : '⚠ HIGH RISK / CHALLENGING MARKET FIT'}
                </div>
                <div style={{ fontSize: '0.85rem', color: '#aaa', marginTop: '0.3rem' }}>
                  Optimal Decision Threshold: {(optimalThreshold * 100).toFixed(0)}%
                </div>
              </div>

              {marketContext && (
                <div style={{ background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: 8, marginBottom: '1.5rem' }}>
                  <div style={{ fontWeight: 700, color: '#ae8e1c', marginBottom: '0.5rem' }}>Market Benchmarks for {marketContext.location}, {marketContext.city}:</div>
                  <ul style={{ listStyle: 'none', paddingLeft: 0, fontSize: '0.9rem', lineHeight: '1.6' }}>
                    <li>• Neighborhood Historical Success Rate: <strong>{(marketContext.location_avg_success_rate * 100).toFixed(1)}%</strong></li>
                    <li>• Cuisine Segment Success Baseline ({marketContext.primary_cuisine}): <strong>{(marketContext.cuisine_avg_success_rate * 100).toFixed(1)}%</strong></li>
                    <li>• Same-Price Bracket Competition Density: <strong>{marketContext.price_bracket_competition} existing restaurants</strong></li>
                  </ul>
                </div>
              )}

              {insights && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div style={{ background: 'rgba(193,223,31,0.08)', padding: '1rem', borderRadius: 8, border: '1px solid rgba(193,223,31,0.2)' }}>
                    <div style={{ color: '#c1df1f', fontWeight: 700, marginBottom: '0.5rem' }}>✓ Key Strength Drivers</div>
                    {insights.positive_factors.map((p, i) => (
                      <div key={i} style={{ fontSize: '0.85rem', marginBottom: '0.4rem', color: '#e0e0e0' }}>• {p}</div>
                    ))}
                  </div>

                  <div style={{ background: 'rgba(255,107,107,0.08)', padding: '1rem', borderRadius: 8, border: '1px solid rgba(255,107,107,0.2)' }}>
                    <div style={{ color: '#ff6b6b', fontWeight: 700, marginBottom: '0.5rem' }}>⚠ Strategic Risk Factors</div>
                    {insights.negative_factors.map((n, i) => (
                      <div key={i} style={{ fontSize: '0.85rem', marginBottom: '0.4rem', color: '#e0e0e0' }}>• {n}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
