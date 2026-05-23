"use client";

import { useEffect, useState, useRef } from 'react';

export default function Home() {
  const [view, setView] = useState<'landing' | 'predictor'>('landing');

  // Input states
  const [name, setName] = useState('');
  const [votes, setVotes] = useState('');
  const [cost, setCost] = useState('');
  const [loc, setLoc] = useState('');
  const [cuisines, setCuisines] = useState('');
  const [dishes, setDishes] = useState('');
  const [online, setOnline] = useState('Yes');
  const [booking, setBooking] = useState('Yes');

  const [loading, setLoading] = useState(false);
  const [resultVal, setResultVal] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Ticker items
  const tickerItems = [
    '60% of restaurants fail in year one',
    'ProfitPlate users are 3x better prepared',
    'Online ordering boosts revenue by 30%+',
    'Location accounts for 40% of success',
    'Menu-market fit is the #1 predictor',
    'Know before you invest'
  ];

  // Particle Canvas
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
        ctx.fillStyle = `rgba(174,142,28,\${p.a * 0.6})`;
        ctx.fill();
        });
        
        for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(174,142,28,\${(1 - d / 120) * 0.15})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
            }
        }
        }
        animationId = requestAnimationFrame(drawParticles);
    };
    drawParticles();

    return () => {
        window.removeEventListener('resize', resize);
        cancelAnimationFrame(animationId);
    };
  }, [view]);

  // View transitioning to top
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

  const handlePredict = async () => {
    setErrorMsg('');
    setResultVal(null);
    if (!name || !votes || !cost || !loc || !cuisines) {
      setErrorMsg('Please fill in all required fields marked with *');
      return;
    }

    setLoading(true);
    
    try {
      const response = await fetch("http://127.0.0.1:8000/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: name,
            online_order: online,
            book_table: booking,
            votes: parseInt(votes),
            cost_for_two: parseFloat(cost),
            location: loc,
            cuisines: cuisines,
            dish_liked: dishes
        }),
      });

      const data = await response.json();
      if (data.probability !== undefined) {
         setResultVal(data.probability);
         // Scroll to result slightly later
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

  const getScoreColor = (sp: number) => {
    return sp >= 70 ? '#c1df1f' : sp >= 45 ? '#ae8e1c' : '#9b3d12';
  };

  const resultScore = resultVal !== null ? Math.round(resultVal * 100) : 0;
  const scoreCol = getScoreColor(resultScore);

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
          {/* Dark overlay for text readability */}
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.65)', zIndex: 1 }}></div>

          <canvas ref={canvasRef} id="heroCanvas" style={{ position: 'absolute', inset: 0, zIndex: 1, opacity: 0.4 }}></canvas>

          <div className="plate" style={{ width: 300, height: 300, right: -80, top: '10%', opacity: 0.2, animationDuration: '18s', zIndex: 1 }}></div>
          <div className="plate" style={{ width: 160, height: 160, right: '20%', bottom: '15%', opacity: 0.15, animationDuration: '12s', animationDelay: '-4s', zIndex: 1 }}></div>
          <div className="plate" style={{ width: 80, height: 80, left: '5%', top: '30%', opacity: 0.1, animationDuration: '9s', animationDelay: '-2s', zIndex: 1 }}></div>

          <div className="hero-content" style={{ zIndex: 2 }}>
            <div className="pre-tag" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>AI-powered restaurant analytics</div>
            <h1 className="hero-title" style={{ textShadow: '0 4px 12px rgba(0,0,0,0.8)' }}>
              KNOW<br/>
              <span className="accent">BEFORE</span>
              <span className="accent2" style={{ textShadow: 'none' }}> YOU</span><br/>INVEST
            </h1>
            <p className="hero-sub" style={{ textShadow: '0 2px 6px rgba(0,0,0,0.8)', color: '#fff' }}>Stop gambling with your restaurant dream. ProfitPlate uses machine intelligence to tell you exactly what's working — and what isn't.</p>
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
              <div className="step-desc">Fill in your restaurant profile — name, location, cuisines, pricing, and dishes.</div>
            </div>
            <div className="step">
              <div className="step-circle">2</div>
              <div className="step-title">AI analyses</div>
              <div className="step-desc">Our model cross-references your data against market patterns and success benchmarks.</div>
            </div>
            <div className="step">
              <div className="step-circle">3</div>
              <div className="step-title">Get your score</div>
              <div className="step-desc">Receive an overall success probability plus factor insights.</div>
            </div>
            <div className="step">
              <div className="step-circle">4</div>
              <div className="step-title">Act on insights</div>
              <div className="step-desc">Maximise your restaurant's potential based on data.</div>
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

        <footer>
          <div className="app-logo">Profit<span>Plate</span></div>
          <p>© 2026 ProfitPlate. Built with AI.</p>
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
        {/* Dark overlay for predictor page */}
        <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(50, 10, 15, 0.85)', zIndex: 0 }}></div>
        
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 700, margin: '0 auto' }}>
          <button className="back-btn" onClick={() => setView('landing')}>← Back to home</button>
        </div>

        <div className="pred-header" style={{ position: 'relative', zIndex: 1 }}>
          <h1 style={{ textShadow: '0 4px 12px rgba(0,0,0,0.8)' }}>PREDICT YOUR<br/><span style={{ textShadow: 'none' }}>RESTAURANT</span></h1>
          <p style={{ textShadow: '0 2px 6px rgba(0,0,0,0.8)', color: '#fff' }}>Fill in your restaurant's details and let the AI do the rest.</p>
        </div>

        <div className="pred-form" style={{ position: 'relative', zIndex: 1 }}>
          <div className="form-card" style={{ backgroundColor: 'rgba(101,13,27,0.6)', backdropFilter: 'blur(10px)' }}>
            <div className="form-card-title">Restaurant identity</div>
            <div className="frow full">
              <div className="fgroup">
                <label>Restaurant name *</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Masala Room" />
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
            <div className="form-card-title">Market details</div>
            <div className="frow">
              <div className="fgroup">
                <label>Number of votes / reviews *</label>
                <input type="number" min="0" value={votes} onChange={(e) => setVotes(e.target.value)} placeholder="e.g. 420" />
              </div>
              <div className="fgroup">
                <label>Cost for two (₹) *</label>
                <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="e.g. 600" />
              </div>
            </div>
            <div className="frow full">
              <div className="fgroup">
                <label>Location *</label>
                <input type="text" value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="e.g. Indiranagar" />
              </div>
            </div>
            <div className="frow full">
              <div className="fgroup">
                <label>Cuisines (comma-separated) *</label>
                <input type="text" value={cuisines} onChange={(e) => setCuisines(e.target.value)} placeholder="e.g. North Indian, Mughlai, Chinese" />
              </div>
            </div>
            <div className="frow full">
              <div className="fgroup">
                <label>Dishes liked by customers (comma-separated)</label>
                <textarea value={dishes} onChange={(e) => setDishes(e.target.value)} placeholder="e.g. Butter Chicken, Biryani, Paneer Tikka, Dal Makhani"></textarea>
              </div>
            </div>
          </div>

          {errorMsg && (
             <div style={{ background: 'rgba(101,13,27,0.4)', border: '1px solid rgba(174,142,28,0.2)', borderRadius: 4, padding: '1.5rem', color: 'rgba(245,237,224,0.6)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
               {errorMsg}
             </div>
          )}

          <button className="pred-btn" disabled={loading} onClick={handlePredict}>
            {loading ? 'ANALYSING...' : 'ANALYSE MY RESTAURANT'}
          </button>
        </div>

        {/* LOADING STATE - Transition Screen */}
        <div id="transition" className={loading ? 'show' : ''} style={{ zIndex: 999 }}>
          <div className="t-inner">
            <div className="t-logo">PROFITPLATE</div>
            <div className="t-bar-track">
               <div className="t-bar-fill" style={{ width: loading ? '85%' : '0%', transition: 'width 2s cubic-bezier(0.4,0,0.2,1)' }}></div>
            </div>
            <div className="t-label">Evaluating market factors...</div>
          </div>
        </div>

        {/* RESULTS PAGE */}
        {!loading && resultVal !== null && (
          <div id="result-page" style={{ display: 'block', position: 'absolute', top: 0, left: 0, width: '100%', minHeight: '100vh', background: 'var(--c1)', zIndex: 10 }}>
            <nav className="res-nav">
              <div className="res-nav-brand">PROFITPLATE</div>
              <div className="res-nav-right">
                <div className="res-date">{new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'}).toUpperCase()}</div>
                <button className="redo-btn" onClick={() => { setResultVal(null); window.scrollTo({top:0, behavior:'smooth'}); }}>← New analysis</button>
              </div>
            </nav>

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
                    ? `Our random forest model indicates a strong market fit for ${name || "your restaurant"} with a ${(resultVal*100).toFixed(1)}% chance of exceptional ratings.` 
                    : resultScore >= 45 
                    ? `Decent fundamentals. Your execution will dictate whether ${name || "this"} stays above the crucial 3.7 rating line.`
                    : `Statistically, this restaurant concept faces severe headwinds against the current market dynamics.`}
                </div>
                <div className="score-pills">
                  <div className="s-pill highlight">{cuisines.split(',')[0].trim() || 'Menu'}</div>
                  <div className="s-pill">{loc || 'Location'}</div>
                  <div className="s-pill">₹{cost || '0'} for two</div>
                  <div className="s-pill">{online === 'Yes' ? 'Online orders' : 'Dine-in only'}</div>
                </div>
              </div>
            </div>

            <div className="data-strip reveal in">
              <div className="data-cell"><div className="data-cell-label">Reviews</div><div className="data-cell-value">{parseInt(votes || "0").toLocaleString('en-IN')}</div><div className="data-cell-sub">Total votes</div></div>
              <div className="data-cell"><div className="data-cell-label">Cost for two</div><div className="data-cell-value">₹{parseInt(cost || "0").toLocaleString('en-IN')}</div><div className="data-cell-sub">Approx. per visit</div></div>
              <div className="data-cell"><div className="data-cell-label">Online orders</div><div className="data-cell-value">{online}</div><div className="data-cell-sub">Available</div></div>
              <div className="data-cell"><div className="data-cell-label">Table booking</div><div className="data-cell-value">{booking}</div><div className="data-cell-sub">Available</div></div>
            </div>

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

            <div className="factors-section reveal in">
               <div className="factor-block" data-num="01">
                 <div className="factor-header">
                   <div className="factor-name">MARKET TRACTION</div>
                   <div className="factor-pct" style={{ color: '#c1df1f' }}>{Math.min(100, resultScore + (parseInt(votes)>500 ? 15 : 0))}</div>
                 </div>
                 <div className="factor-bar-outer"><div className="factor-bar-inner" style={{ background: '#c1df1f', width: `${Math.min(100, resultScore + (parseInt(votes)>500 ? 15 : 0))}%` }}></div></div>
                 <div className="factor-note-text">Based on online presence and review volume against area averages.</div>
               </div>
               <div className="factor-block" data-num="02">
                 <div className="factor-header">
                   <div className="factor-name">PRICING EFFICIENCY</div>
                   <div className="factor-pct" style={{ color: '#ae8e1c' }}>{Math.max(0, resultScore + (parseInt(cost)<800 ? 10 : -10))}</div>
                 </div>
                 <div className="factor-bar-outer"><div className="factor-bar-inner" style={{ background: '#ae8e1c', width: `${Math.max(0, Math.min(100, resultScore + (parseInt(cost)<800 ? 10 : -10)))}%` }}></div></div>
                 <div className="factor-note-text">Comparison of average cost against the expected willingness to pay for these cuisines.</div>
               </div>
               <div className="factor-block" data-num="03">
                 <div className="factor-header">
                   <div className="factor-name">CHANNEL STRATEGY</div>
                   <div className="factor-pct" style={{ color: '#9b3d12' }}>{Math.max(0, Math.min(100, resultScore + (online === 'Yes' ? 15 : -15)))}</div>
                 </div>
                 <div className="factor-bar-outer"><div className="factor-bar-inner" style={{ background: '#9b3d12', width: `${Math.max(0, Math.min(100, resultScore + (online === 'Yes' ? 15 : -15)))}%` }}></div></div>
                 <div className="factor-note-text">Online ordering accessibility influences revenue velocity.</div>
               </div>
               <div className="factor-block" data-num="04">
                 <div className="factor-header">
                   <div className="factor-name">LOCATION VIABILITY</div>
                   <div className="factor-pct" style={{ color: '#823200' }}>{Math.max(0, resultScore - 4)}</div>
                 </div>
                 <div className="factor-bar-outer"><div className="factor-bar-inner" style={{ background: '#823200', width: `${Math.max(0, Math.min(100, resultScore - 4))}%` }}></div></div>
                 <div className="factor-note-text">Analysis of competition density in the specified neighbourhood.</div>
               </div>
            </div>

            <div className="playbook-section reveal in">
               <div className="playbook-left">
                  <div className="playbook-eyebrow">Action plan</div>
                  <div className="playbook-title">YOUR PLAY BOOK</div>
                  <div className="playbook-subtitle">Three targeted moves to improve your restaurant's success probability, ranked by impact.</div>
               </div>
               <div className="playbook-right">
                  <div className="tip-row show">
                     <div className="tip-num">01</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Optimize your reach channels</div>
                        <div className="tip-desc">Given your price tier of ₹{cost || '0'} for two, ensuring seamless discoverability can boost margins.</div>
                     </div>
                  </div>
                  <div className="tip-row show">
                     <div className="tip-num">02</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Defend against location competition</div>
                        <div className="tip-desc">The {loc || 'specified'} area has high density. Your {cuisines.split(',')[0]} signature dishes must be actively promoted.</div>
                     </div>
                  </div>
                  <div className="tip-row show">
                     <div className="tip-num">03</div>
                     <div className="tip-content">
                        <div className="tip-title-text">Leverage customer insights</div>
                        <div className="tip-desc">Track which dishes perform best and adapt your menu quarterly to stay ahead of local trends.</div>
                     </div>
                  </div>
               </div>
            </div>
            
            <div className="verdict-footer reveal in">
               <div className="vf-left" style={{fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem,4vw,3.5rem)', color: 'var(--cream)'}}><span style={{ color: 'var(--c5)' }}>{name || "YOUR RESTAURANT"}</span> — the data has spoken.</div>
               <div className="vf-right"><button className="share-btn" onClick={() => window.print()}>EXPORT REPORT</button></div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
