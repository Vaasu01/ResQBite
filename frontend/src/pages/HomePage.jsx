import { useState, useEffect } from "react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import {
  HeartIcon,
  ShoppingBagIcon,
  TruckIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  UserPlusIcon,
  ArrowLeftOnRectangleIcon,
  Squares2X2Icon,
  Bars3Icon,
  XMarkIcon,
  CheckCircleIcon,
  BuildingOffice2Icon,
  UserGroupIcon,
  EnvelopeIcon,
  MapPinIcon,
  ClockIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "@contexts/AuthContext.jsx";

const dashboardPaths = {
  admin: "/admin/dashboard",
  donor: "/donor/dashboard",
  ngo: "/ngo/dashboard",
  volunteer: "/volunteer/dashboard",
};

export default function HomePage() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const dashboardPath = user ? dashboardPaths[user.role] || "/profile" : null;

  // Handle smooth scrolling for hash links
  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    if (id === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const element = document.getElementById(id);
    if (element) {
      const offset = 80;
      const bodyRect = document.body.getBoundingClientRect().top;
      const elementRect = element.getBoundingClientRect().top;
      const elementPosition = elementRect - bodyRect;
      const offsetPosition = elementPosition - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth",
      });
    }
  };

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      setTimeout(() => scrollToSection(id), 100);
    }
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-dark-bg text-[#1F2420] dark:text-dark-text font-sans flex flex-col justify-between selection:bg-[#E5ECE7] selection:text-[#1E4631] transition-colors duration-200">
      
      {/* ── Top Navigation Bar ────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-[#FAF7F2]/95 dark:bg-dark-card/95 backdrop-blur-md border-b border-[#E8E2D8] dark:border-dark-border transition-colors">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          
          {/* Brand Logo */}
          <button
            onClick={() => scrollToSection("top")}
            className="flex items-center gap-3 text-left focus:outline-none group cursor-pointer"
          >
            <img src="/favicon.svg" alt="ResQBite" className="w-10 h-10 object-contain" />
            <div>
              <span className="font-serif text-2xl font-bold tracking-tight text-[#173D29] dark:text-dark-text block leading-tight">
                ResQBite
              </span>
              <span className="block text-[9px] uppercase tracking-[0.18em] font-bold text-[#756F67] dark:text-dark-muted">
                Turning surplus into sustenance
              </span>
            </div>
          </button>

          {/* Desktop Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-semibold text-[#1F2420]/80 dark:text-dark-muted">
            <button
              onClick={() => scrollToSection("top")}
              className="hover:text-[#173D29] dark:hover:text-white transition-colors cursor-pointer"
            >
              Home
            </button>
            <button
              onClick={() => scrollToSection("about")}
              className="hover:text-[#173D29] dark:hover:text-white transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              onClick={() => scrollToSection("how-it-works")}
              className="hover:text-[#173D29] dark:hover:text-white transition-colors cursor-pointer"
            >
              How It Works
            </button>
            <button
              onClick={() => scrollToSection("contact")}
              className="hover:text-[#173D29] dark:hover:text-white transition-colors cursor-pointer"
            >
              Contact
            </button>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-3">
            
            {user ? (
              <RouterLink
                to={dashboardPath}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer"
              >
                <Squares2X2Icon className="w-4 h-4 text-[#D4E4D9]" />
                <span>Go to Dashboard</span>
              </RouterLink>
            ) : (
              <>
                <RouterLink
                  to="/login"
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#1F2420] dark:text-dark-text hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated transition-colors"
                >
                  <ArrowLeftOnRectangleIcon className="w-4 h-4 text-[#756F67]" />
                  <span>Sign In</span>
                </RouterLink>

                <RouterLink
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#173D29] dark:text-dark-text border border-[#173D29] dark:border-dark-border hover:bg-[#173D29] hover:text-white dark:hover:bg-dark-elevated transition-colors cursor-pointer"
                >
                  <span>Create Account</span>
                </RouterLink>
              </>
            )}

            {/* Mobile Hamburger Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2.5 rounded-xl text-[#1F2420] dark:text-dark-text hover:bg-[#EFEAE2] dark:hover:bg-dark-elevated md:hidden transition-colors cursor-pointer"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? (
                <XMarkIcon className="w-6 h-6" />
              ) : (
                <Bars3Icon className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#FAF7F2] dark:bg-dark-card border-b border-[#E8E2D8] dark:border-dark-border px-6 py-6 space-y-4 shadow-xl">
            <nav className="flex flex-col space-y-3 font-semibold text-base text-[#1F2420] dark:text-dark-text">
              <button
                onClick={() => scrollToSection("top")}
                className="text-left py-2 border-b border-[#E8E2D8]/60 dark:border-dark-border"
              >
                Home
              </button>
              <button
                onClick={() => scrollToSection("about")}
                className="text-left py-2 border-b border-[#E8E2D8]/60 dark:border-dark-border"
              >
                About
              </button>
              <button
                onClick={() => scrollToSection("how-it-works")}
                className="text-left py-2 border-b border-[#E8E2D8]/60 dark:border-dark-border"
              >
                How It Works
              </button>
              <button
                onClick={() => scrollToSection("contact")}
                className="text-left py-2 border-b border-[#E8E2D8]/60 dark:border-dark-border"
              >
                Contact
              </button>
            </nav>

            <div className="pt-2 flex flex-col gap-3">
              {user ? (
                <RouterLink
                  to={dashboardPath}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-3 rounded-xl bg-[#173D29] text-white text-center font-semibold text-sm shadow"
                >
                  Go to Dashboard
                </RouterLink>
              ) : (
                <>
                  <RouterLink
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-3 rounded-xl border border-[#DCD5CA] dark:border-dark-border text-center font-semibold text-sm text-[#1F2420] dark:text-dark-text"
                  >
                    Sign In
                  </RouterLink>
                  <RouterLink
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-3 rounded-xl bg-[#173D29] text-white text-center font-semibold text-sm shadow"
                  >
                    Create Account
                  </RouterLink>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ── Main Content Container ────────────────────────────────────────── */}
      <main className="flex-1">

        {/* ── HERO SECTION ──────────────────────────────────────────────── */}
        <section id="top" className="relative min-h-[620px] lg:min-h-[700px] flex items-center justify-center overflow-hidden">
          
          {/* Background Image Layer */}
          <div className="absolute inset-0 z-0">
            <img
              src="/images/home/hero-food-sharing.jpg"
              alt="Community Food Rescue Sharing"
              className="w-full h-full object-cover object-center scale-105 transform filter brightness-95 contrast-[1.05]"
            />
            {/* Deep Warm Forest Overlay for readability */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#112D1E]/95 via-[#173D29]/85 to-[#1F2420]/75" />
            <div className="absolute inset-0 bg-black/20" />
          </div>

          {/* Real HTML Content Layer */}
          <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 text-white w-full">
            <div className="max-w-3xl space-y-7 animate-fade-up">
              
              {/* Eyebrow Label */}
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#E5ECE7]/20 backdrop-blur-md text-[#E5ECE7] border border-[#E5ECE7]/30 text-xs font-bold uppercase tracking-[0.2em] shadow-sm">
                <ShieldCheckIcon className="w-4 h-4 text-[#C96F4A]" />
                <span>RESCUE • REDISTRIBUTE • NOURISH</span>
              </div>

              {/* Main Headline */}
              <h1 className="font-serif text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.12] drop-shadow-sm">
                Good Food <br />
                Should Feed People, <br />
                <span className="text-[#F2C94C]">Not Landfills</span>
              </h1>

              {/* Supporting Description */}
              <p className="text-sm sm:text-base md:text-xl text-[#E5ECE7]/90 font-normal max-w-2xl leading-relaxed font-sans">
                ResQBite connects surplus food donors, verified Recipients, and dedicated delivery agents to eliminate food waste and deliver fresh meals where needed most.
              </p>

              {/* CTA Action Buttons */}
              <div className="pt-3 flex flex-col sm:flex-row flex-wrap items-center gap-3 sm:gap-4">
                {user ? (
                  <RouterLink
                    to={dashboardPath}
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 sm:px-7 sm:py-4 rounded-xl bg-[#C96F4A] hover:bg-[#B55F3B] text-white text-sm sm:text-base font-semibold transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 cursor-pointer w-full sm:w-auto"
                  >
                    <span>Go to My Dashboard</span>
                    <ArrowRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </RouterLink>
                ) : (
                  <RouterLink
                    to="/register"
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 sm:px-7 sm:py-4 rounded-xl bg-[#C96F4A] hover:bg-[#B55F3B] text-white text-sm sm:text-base font-semibold transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 cursor-pointer w-full sm:w-auto"
                  >
                    <span>Join ResQBite Now</span>
                    <ArrowRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </RouterLink>
                )}

                <button
                  onClick={() => scrollToSection("how-it-works")}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:px-7 sm:py-4 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/30 backdrop-blur-md text-sm sm:text-base font-semibold transition-all cursor-pointer w-full sm:w-auto"
                >
                  <span>Learn More</span>
                  <ChevronDownIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Trust Badges */}
              <div className="pt-6 flex flex-wrap items-center gap-4 sm:gap-6 text-[11px] sm:text-xs font-medium text-[#E5ECE7]/80">
                <div className="flex items-center gap-2">
                  <CheckCircleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F2C94C]" />
                  <span>OTP Verified Handoffs</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F2C94C]" />
                  <span>Razorpay Standard Checkout</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircleIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F2C94C]" />
                  <span>Real-Time Hyperlocal Map</span>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* ── THREE ROLE CARDS SECTION ───────────────────────────────────── */}
        <section id="about" className="py-20 lg:py-28 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#C96F4A]">
              Ecosystem Roles
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
              Built for Everyone in the Food Recovery Chain
            </h2>
            <p className="text-sm sm:text-base text-[#756F67] dark:text-dark-muted">
              Whether you are a food business with surplus meals, a shelter feeding the hungry, or a delivery driver, ResQBite equips you with real-time tools.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            
            {/* Card 1: For Donors */}
            <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-3xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#173D29]/40 transition-all flex flex-col justify-between group">
              <div>
                <div className="relative h-56 overflow-hidden">
                  <img
                    src="/images/home/donor-food.jpg"
                    alt="Food Donor Surplus Meals"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-4 left-4 w-10 h-10 rounded-2xl bg-white/90 dark:bg-dark-card/90 backdrop-blur-md border border-white/50 text-[#173D29] flex items-center justify-center shadow-xs">
                    <ShoppingBagIcon className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-7 space-y-4">
                  <span className="text-[10px] uppercase font-bold tracking-[0.16em] text-[#C96F4A]">
                    Surplus Donors
                  </span>
                  <h3 className="font-serif text-2xl font-bold text-[#1F2420] dark:text-dark-text">
                    For Donors
                  </h3>
                  <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                    Post surplus fresh or cooked meals effortlessly. Save bank payout details for internal ledger earnings and track your community impact live.
                  </p>

                  <ul className="space-y-2 text-xs text-[#1F2420] dark:text-dark-text pt-2 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>Post fresh & cooked surplus in seconds</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>Set pickup windows & safety guidelines</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>Track live CO2 & meal impact metrics</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="p-7 pt-0">
                <RouterLink
                  to={user?.role === "donor" ? "/donor/listings/new" : "/register"}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-sm font-semibold transition-all shadow-xs cursor-pointer"
                >
                  <span>Start Donating</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </RouterLink>
              </div>
            </div>

            {/* Card 2: For Recipients & NGOs */}
            <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-3xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#C96F4A]/40 transition-all flex flex-col justify-between group">
              <div>
                <div className="relative h-56 overflow-hidden">
                  <img
                    src="/images/home/ngo-community.jpg"
                    alt="NGO Community Meal Distribution"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-4 left-4 w-10 h-10 rounded-2xl bg-white/90 dark:bg-dark-card/90 backdrop-blur-md border border-white/50 text-[#C96F4A] flex items-center justify-center shadow-xs">
                    <HeartIcon className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-7 space-y-4">
                  <span className="text-[10px] uppercase font-bold tracking-[0.16em] text-[#C96F4A]">
                    Verified Organizations
                  </span>
                  <h3 className="font-serif text-2xl font-bold text-[#1F2420] dark:text-dark-text">
                    For Recipients & NGOs
                  </h3>
                  <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                    Claim available food items instantly. Seamlessly pay via standard Razorpay checkout for paid donations and arrange direct agent deliveries.
                  </p>

                  <ul className="space-y-2 text-xs text-[#1F2420] dark:text-dark-text pt-2 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#C96F4A]" />
                      <span>Real-time map of nearby available food</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#C96F4A]" />
                      <span>Instant atomic claim reservation</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#C96F4A]" />
                      <span>Automated volunteer delivery dispatch</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="p-7 pt-0">
                <RouterLink
                  to={user?.role === "ngo" ? "/ngo/listings" : "/register"}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#C96F4A] hover:bg-[#B55F3B] text-white text-sm font-semibold transition-all shadow-xs cursor-pointer"
                >
                  <span>Join as NGO</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </RouterLink>
              </div>
            </div>

            {/* Card 3: For Delivery Agents */}
            <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-3xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#173D29]/40 transition-all flex flex-col justify-between group">
              <div>
                <div className="relative h-56 overflow-hidden">
                  <img
                    src="/images/home/delivery-agent.jpg"
                    alt="Volunteer Delivery Agent"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-4 left-4 w-10 h-10 rounded-2xl bg-white/90 dark:bg-dark-card/90 backdrop-blur-md border border-white/50 text-[#173D29] flex items-center justify-center shadow-xs">
                    <TruckIcon className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-7 space-y-4">
                  <span className="text-[10px] uppercase font-bold tracking-[0.16em] text-[#C96F4A]">
                    Delivery Fleet
                  </span>
                  <h3 className="font-serif text-2xl font-bold text-[#1F2420] dark:text-dark-text">
                    For Delivery Agents
                  </h3>
                  <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                    Accept hyperlocal pickup and delivery tasks. Complete OTP-verified handoffs, ensure food quality, and earn delivery stipends.
                  </p>

                  <ul className="space-y-2 text-xs text-[#1F2420] dark:text-dark-text pt-2 font-medium">
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>Hyperlocal task map & routing</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>OTP-verified pickup & drop-off</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-[#173D29]" />
                      <span>Earn stipends & delivery badges</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="p-7 pt-0">
                <RouterLink
                  to={user?.role === "volunteer" ? "/volunteer/tasks" : "/register"}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white text-sm font-semibold transition-all shadow-xs cursor-pointer"
                >
                  <span>Join as Delivery Agent</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </RouterLink>
              </div>
            </div>

          </div>
        </section>

        {/* ── HOW RESQBITE WORKS SECTION ─────────────────────────────────── */}
        <section id="how-it-works" className="py-20 lg:py-24 bg-[#EFEAE2] dark:bg-dark-surface border-y border-[#E8E2D8] dark:border-dark-border">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#173D29] dark:text-[#8BAA97]">
                Simplified Process
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
                How ResQBite Works
              </h2>
              <p className="text-sm sm:text-base text-[#756F67] dark:text-dark-muted">
                A seamless four-step hyperlocal food rescue network connecting surplus food to people in need.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 relative">
              
              {/* Step 1 */}
              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-7 space-y-4 relative shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#173D29] text-white font-serif font-bold text-lg flex items-center justify-center shadow-xs">
                  01
                </div>
                <h3 className="font-serif text-xl font-bold text-[#1F2420] dark:text-dark-text">
                  Post or Claim
                </h3>
                <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                  Surplus donors post fresh or cooked meals in seconds. Verified Recipients browse the live map and claim items immediately.
                </p>
              </div>

              {/* Step 2 */}
              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-7 space-y-4 relative shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#173D29] text-white font-serif font-bold text-lg flex items-center justify-center shadow-xs">
                  02
                </div>
                <h3 className="font-serif text-xl font-bold text-[#1F2420] dark:text-dark-text">
                  Secure Payment
                </h3>
                <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                  Paid listings trigger standard Razorpay checkout with atomic 10-minute listing locks to ensure safe, guaranteed reservations.
                </p>
              </div>

              {/* Step 3 */}
              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-7 space-y-4 relative shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#173D29] text-white font-serif font-bold text-lg flex items-center justify-center shadow-xs">
                  03
                </div>
                <h3 className="font-serif text-xl font-bold text-[#1F2420] dark:text-dark-text">
                  Pick & Deliver
                </h3>
                <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                  Dedicated delivery volunteers accept tasks on their mobile dashboard and complete OTP-verified handoffs from donor to NGO.
                </p>
              </div>

              {/* Step 4 */}
              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-7 space-y-4 relative shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#173D29] text-white font-serif font-bold text-lg flex items-center justify-center shadow-xs">
                  04
                </div>
                <h3 className="font-serif text-xl font-bold text-[#1F2420] dark:text-dark-text">
                  Create Impact
                </h3>
                <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed">
                  Wholesome meals reach vulnerable individuals, eliminating food waste while building stronger, more resilient local communities.
                </p>
              </div>

            </div>

          </div>
        </section>

        {/* ── LARGE MISSION / IMPACT BANNER ──────────────────────────────── */}
        <section className="py-20 lg:py-24 bg-[#173D29] text-white relative overflow-hidden">
          {/* Subtle Decorative SVG Ring */}
          <div className="absolute right-0 bottom-0 translate-x-1/3 translate-y-1/3 w-[500px] h-[500px] rounded-full border border-white/10 pointer-events-none" />
          
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 space-y-8">
            <div className="max-w-3xl mx-auto space-y-4">
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#F2C94C]">
                Our Collective Mission
              </span>
              <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
                Build a More Sustainable, Compassionate Tomorrow
              </h2>
              <p className="text-base sm:text-lg text-[#E5ECE7]/90 max-w-2xl mx-auto font-sans leading-relaxed">
                Every meal shared is a step towards a kinder, healthier, and more equitable world. Join thousands of donors, Recipients, and volunteers making a direct impact today.
              </p>
            </div>

            <div>
              <RouterLink
                to={user ? dashboardPath : "/register"}
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-[#C96F4A] hover:bg-[#B55F3B] text-white text-base font-semibold transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 cursor-pointer"
              >
                <span>{user ? "Go to My Dashboard" : "Get Started Today"}</span>
                <ArrowRightIcon className="w-5 h-5" />
              </RouterLink>
            </div>
          </div>
        </section>

        {/* ── CONTACT & FAQ SECTION ──────────────────────────────────────── */}
        <section id="contact" className="py-20 lg:py-24 bg-[#EFEAE2] dark:bg-dark-surface border-t border-[#E8E2D8] dark:border-dark-border">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#173D29] dark:text-[#8BAA97]">
                Support & Inquiries
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight">
                Get in Touch with ResQBite
              </h2>
              <p className="text-sm sm:text-base text-[#756F67] dark:text-dark-muted">
                Have questions about food claims, volunteer tasks, or enterprise partnerships? Our support team is here for you.
              </p>
            </div>

            {/* Contact Information Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-6 text-center space-y-3 shadow-xs">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#173D29]/10 text-[#173D29] dark:text-[#8BAA97] flex items-center justify-center">
                  <EnvelopeIcon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-[#1F2420] dark:text-dark-text">
                  Email Support
                </h3>
                <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
                  resqbitesupport@gmail.com
                </p>
              </div>

              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-6 text-center space-y-3 shadow-xs">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#173D29]/10 text-[#173D29] dark:text-[#8BAA97] flex items-center justify-center">
                  <MapPinIcon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-[#1F2420] dark:text-dark-text">
                  ResQBite HQ
                </h3>
                <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
                  Hootagalli, Mysuru, India
                </p>
              </div>

              <div className="bg-white dark:bg-dark-card border border-[#E8E2D8] dark:border-dark-border rounded-2xl p-6 text-center space-y-3 shadow-xs">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#173D29]/10 text-[#173D29] dark:text-[#8BAA97] flex items-center justify-center">
                  <ClockIcon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-[#1F2420] dark:text-dark-text">
                  Operating Hours
                </h3>
                <p className="text-xs text-[#756F67] dark:text-dark-muted font-medium">
                  24/7 Active Food Rescue Network
                </p>
              </div>

            </div>

          </div>
        </section>

      </main>

      {/* ── PREMIUM FOOTER ────────────────────────────────────────────────── */}
      <footer className="bg-white dark:bg-dark-card border-t border-[#E8E2D8] dark:border-dark-border py-12 text-xs text-[#756F67] dark:text-dark-muted font-medium">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-8 border-b border-[#E8E2D8]/80 dark:border-dark-border">
            
            {/* Logo */}
            <div className="flex items-center gap-3">
              <img src="/favicon.svg" alt="ResQBite" className="w-8 h-8 object-contain" />
              <div>
                <span className="font-serif text-lg font-bold text-[#173D29] dark:text-dark-text block">
                  ResQBite
                </span>
                <span className="text-[9px] uppercase tracking-widest font-bold text-[#756F67]">
                  Turning surplus into sustenance
                </span>
              </div>
            </div>

            {/* Quick Links */}
            <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-[#1F2420] dark:text-dark-text">
              <button onClick={() => scrollToSection("top")} className="hover:text-[#173D29] cursor-pointer">
                Home
              </button>
              <button onClick={() => scrollToSection("about")} className="hover:text-[#173D29] cursor-pointer">
                About
              </button>
              <button onClick={() => scrollToSection("how-it-works")} className="hover:text-[#173D29] cursor-pointer">
                How It Works
              </button>
              <button onClick={() => scrollToSection("contact")} className="hover:text-[#173D29] cursor-pointer">
                Contact
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-center sm:text-left">
              © {new Date().getFullYear()} ResQBite — Turning surplus into sustenance.
              <br className="sm:hidden" />
              <span className="hidden sm:inline"> </span>
              <span className="block sm:inline text-center sm:text-left">All rights reserved.</span>
            </p>
            <div className="flex items-center gap-6">
              <button onClick={() => scrollToSection("contact")} className="hover:text-[#1F2420]">Privacy Policy</button>
              <button onClick={() => scrollToSection("contact")} className="hover:text-[#1F2420]">Terms of Service</button>
              <button onClick={() => scrollToSection("contact")} className="hover:text-[#1F2420]">Support</button>
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
}
