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

        {/* LOADING & RESULT STATE */}
        <div id="result-val-box" className={`result-box ${loading || resultVal !== null ? 'show' : ''}`} style={{ position: 'relative', zIndex: 1 }}>
          {loading && (
             <div className="loading-state">Analysing your restaurant<span className="loading-dots"><span>.</span><span>.</span><span>.</span></span></div>
          )}
          {!loading && resultVal !== null && (
            <>
              <div className="result-hero" style={{ flexDirection: 'column', backgroundColor: 'rgba(101,13,27,0.6)', backdropFilter: 'blur(10px)' }}>
                <div className="score-ring" style={{ borderColor: scoreCol }}>
                  <div className="big" style={{ color: scoreCol }}>{resultScore}</div>
                  <div className="sm">/ 100 probability</div>
                </div>
                <div className="verdict-area" style={{ textAlign: 'center' }}>
                  <h2>{resultScore >= 70 ? 'STRONG POTENTIAL' : resultScore >= 45 ? 'MODERATE RISK' : 'HIGH RISK'}</h2>
                  <p>Our machine learning model analyzed the provided stats for {name || "your restaurant"}.</p>
                </div>
              </div>
              
              <div className="tips-box" style={{ marginTop: '2rem', backgroundColor: 'rgba(130,50,0,0.6)', backdropFilter: 'blur(10px)' }}>
                <div className="tips-title">BASED ON YOUR INPUT</div>
                <div className="tip">
                   <span className="tip-arrow">→</span>
                   <span>Model suggests a probability rate of {(resultVal*100).toFixed(2)}% to achieve a Zomato rating higher than 3.7.</span>
                </div>
                <div className="tip">
                   <span className="tip-arrow">→</span>
                   <span>Keep your {cost && `₹${cost}`} pricing competitive based on the {cuisines || "specified"} market expectations.</span>
                </div>
                {resultScore < 50 && (
                  <div className="tip">
                     <span className="tip-arrow">→</span>
                     <span>Consider pivoting your strategy. Often, high initial investments coupled with tough locations lower long-term success probabilities.</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
