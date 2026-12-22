import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft, ArrowRight, Award, BookOpen, Briefcase, Building2, Check, CheckCircle2,
  CircleHelp, Eye, EyeOff, GraduationCap, Layers3, Lock, Mail, ShieldCheck, School,
  Sparkles, User, Users,
} from 'lucide-react';
import PlacePrepLogo from '../components/PlacePrepLogo';
import campusLoginHero from '../assets/images/campus_dusk_bg.jpg';
import { setCurrentUser, setPortalMode, setPortalRole, setGraduationBatch } from '../services/storage';
import { AuthApi } from '../services/api';
import { SIGNUP_BRANCHES } from '../data/initialAcademicRecords';

const portalOptions = [
  { id: 'institute', label: 'Institute', icon: School },
  { id: 'placement', label: 'Placement', icon: Briefcase },
];

const rolesByPortal = {
  institute: [
    { id: 'student', label: 'Student', icon: GraduationCap, description: 'Prepare and apply' },
    { id: 'teacher', label: 'Faculty', icon: BookOpen, description: 'Guide your cohort' },
    { id: 'hod', label: 'HOD', icon: Award, description: 'See department insights' },
    { id: 'management', label: 'Management', icon: Building2, description: 'Location & geofence' },
  ],
  placement: [
    { id: 'tpo', label: 'TPO Officer', icon: Building2, description: 'Manage campus drives' },
    { id: 'coordinator', label: 'Coordinator', icon: Users, description: 'Run placement ops' },
    { id: 'hr', label: 'Recruiter', icon: Briefcase, description: 'Discover candidates' },
    { id: 'director', label: 'Director', icon: ShieldCheck, description: 'Monitor outcomes' },
    { id: 'student', label: 'Student', icon: GraduationCap, description: 'View drives, eligibility & jobs' },
  ],
};

// Public credentials for the isolated local Student demo account.
const studentDemo = { email: 'student@demo.placeprep.edu', password: 'PlacePrepDemo2026' };

const showcaseDemo = import.meta.env.DEV && import.meta.env.VITE_PLACEPREP_SHOWCASE === 'true';

const demoEmailByRole = {
  student: studentDemo.email,
  teacher: 'teacher@placeprep.com',
  hod: 'hod@placeprep.com',
  management: import.meta.env.VITE_MANAGEMENT_EMAIL || 'management@placeprep.com',
  tpo: 'tpo@placeprep.edu',
  coordinator: 'coordinator@placeprep.com',
  hr: 'recruiter@placeprep.com',
  director: 'director@placeprep.com',
};

const defaultRoleFor = (portal) => (portal === 'placement' ? 'tpo' : 'student');

export const isCollegeEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const lower = email.trim().toLowerCase();
  return (
    lower.endsWith('.edu') ||
    lower.endsWith('.ac.in') ||
    lower.endsWith('.edu.in') ||
    /^[^\s@]+@[^\s@]+\.(edu|ac\.in|edu\.in|[a-z0-9-]+\.edu|[a-z0-9-]+\.ac\.in)$/i.test(lower)
  );
};

const fieldClass = 'auth-input';

export default function AuthPortalPage({ initialPortal = 'institute', initialMode = 'login', initialRole = null, onAuthSuccess, onBackToGateway }) {
  const safeInitialPortal = initialPortal === 'placement' ? 'placement' : 'institute';
  const [portalBranch, setPortalBranch] = useState(safeInitialPortal);
  const [authMode, setAuthMode] = useState(initialMode || 'login');
  const [selectedRole, setSelectedRole] = useState(initialRole || defaultRoleFor(safeInitialPortal));
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialPortal) setPortalBranch(initialPortal === 'placement' ? 'placement' : 'institute');
    if (initialMode) setAuthMode(initialMode);
    if (initialRole) setSelectedRole(initialRole);
  }, [initialPortal, initialMode, initialRole]);

  const [formData, setFormData] = useState({
    fullName: '', email: '', password: '', confirmPassword: '',
    rollNumber: '', college: '', branch: '', customBranch: '', batch: '',
  });

  useEffect(() => {
    if (authMode === 'register') {
      setFormData(current => ({ ...current, password: '', confirmPassword: '' }));
      setShowPassword(false);
    }
  }, [authMode]);

  const activePortal = useMemo(() => portalOptions.find((item) => item.id === portalBranch), [portalBranch]);
  const ActivePortalIcon = activePortal.icon;
  const roleOptions = rolesByPortal[portalBranch];
  const staffRegistration = authMode === 'register' && selectedRole !== 'student' && !showcaseDemo;

  const handleRoleSelect = (roleId) => {
    setSelectedRole(roleId);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const changePortal = (branch) => {
    setPortalBranch(branch);
    handleRoleSelect(defaultRoleFor(branch));
  };

  const changeAuthMode = (mode) => {
    setFormData(current => ({ ...current, password: '', confirmPassword: '' }));
    setShowPassword(false);
    setAuthMode(mode);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const signIn = async (email, password) => {
    const response = await AuthApi.login({ email, password });
    const user = response?.user;
    if (!user || !response.token) throw new Error('Unable to start a sign-in session.');
    if (String(user.role).toLowerCase() !== selectedRole) {
      AuthApi.logout();
      throw new Error('Choose the role assigned to your account and try again.');
    }
    const destinationPortal = user.role === 'management' ? 'management' : portalBranch;
    setCurrentUser(user);
    setPortalMode(destinationPortal);
    setPortalRole(user.role);
    if (user.graduationBatch) setGraduationBatch(user.graduationBatch);

    // Determine redirect target strictly for Student in Placement Portal
    let targetRoute = null;
    if (destinationPortal === 'placement' && (selectedRole === 'student' || user.role === 'student')) {
      const isProfileComplete = user.onboardingCompleted === true && user.onboardingStatus === 'COMPLETED';
      if (!isProfileComplete) {
        targetRoute = 'student-onboarding';
      } else {
        targetRoute = 'placement-portal';
      }
    }

    onAuthSuccess(user, destinationPortal, targetRoute);
  };

  const autofillDemo = async () => {
    const email = showcaseDemo
      ? `${selectedRole}@demo.placeprep.edu`
      : demoEmailByRole[selectedRole].trim().toLowerCase();
    const enteredPassword = formData.email.trim().toLowerCase() === email ? formData.password : '';
    setFormData(current => ({ ...current, email, password: enteredPassword }));
    setErrorMsg('');
    setSuccessMsg('');

    if (!import.meta.env.DEV || isSubmitting) return;

    setIsSubmitting(true);
    try {
      let password = showcaseDemo || selectedRole === 'student' ? studentDemo.password : enteredPassword;
      if (!password && window.PasswordCredential && navigator.credentials) {
        const saved = await navigator.credentials
          .get({ password: true, mediation: 'required' })
          .catch(() => null);
        if (saved?.type === 'password' && saved.id.toLowerCase() === email) {
          password = saved.password;
        }
      }

      if (!password) {
        setErrorMsg('Enter or select the saved demo password, then click Demo autofill.');
        return;
      }

      await signIn(email, password);
    } catch (error) {
      setErrorMsg(error.message || 'Unable to sign in with this demo account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);
    try {
      const email = formData.email.trim().toLowerCase();
      if (!email || !formData.password) throw new Error('Enter your email and password.');
      if (authMode === 'register') {
        if (staffRegistration) throw new Error('Staff accounts must be created by an administrator.');
        if (!formData.fullName.trim()) throw new Error('Enter your full name.');
        if (selectedRole === 'student') {
          if (!formData.branch || !formData.branch.trim()) throw new Error('Please select your branch.');
          if (formData.branch === 'Other' && (!formData.customBranch || !formData.customBranch.trim())) {
            throw new Error('Please enter your branch / specialization.');
          }
        }
        if (selectedRole === 'student' && !isCollegeEmail(email)) throw new Error('Use your official college email.');
        if (formData.password !== formData.confirmPassword) throw new Error('Passwords do not match.');
      }

      if (authMode === 'register') {
        const response = await AuthApi.register({
          name: formData.fullName.trim(),
          email,
          role: selectedRole,
          password: formData.password,
          college: formData.college,
          branch: formData.branch === 'Other' ? formData.customBranch.trim() : formData.branch,
          graduationBatch: formData.batch,
          rollNumber: formData.rollNumber,
        });
        if (!response?.user) throw new Error('Unable to create your account.');
        if (response.user.role !== selectedRole) throw new Error('This signup is unavailable for the selected role.');
        setFormData(current => ({ ...current, email, password: '', confirmPassword: '' }));
        setAuthMode('login');
        setSuccessMsg('Account created. Sign in with your email and password.');
        return;
      }

      await signIn(email, formData.password);
    } catch (error) {
      setErrorMsg(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAuthBack = () => {
    setErrorMsg('');
    if (authMode === 'register') {
      changeAuthMode('login');
      return;
    }
    if (typeof onBackToGateway === 'function') {
      onBackToGateway();
    }
  };

  return (
    <div className="auth-page min-h-screen w-full flex flex-col justify-between py-4 sm:py-6 lg:py-8 px-4 sm:px-6 lg:px-8 antialiased">
      <div className="mx-auto w-full max-w-6xl my-auto flex flex-col justify-between gap-4">
        
        {/* Header Bar */}
        <header className="flex items-center justify-between px-1 shrink-0 py-1">
          <button 
            type="button"
            onClick={handleAuthBack} 
            className="auth-back-button inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white text-slate-700 hover:text-indigo-900 text-xs font-bold border border-slate-200/80 shadow-xs transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{authMode === 'register' ? 'Back to Sign in' : 'All portals'}</span>
          </button>
          <PlacePrepLogo className="h-7 sm:h-8 w-auto" theme="light" />
          <div className="hidden sm:inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white/80 border border-slate-200/70 px-3 py-1.5 rounded-xl shadow-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Secure campus access</span>
          </div>
        </header>

        {/* Auth Shell Container - Fully Responsive & Centered */}
        <div className="auth-shell overflow-hidden rounded-3xl lg:rounded-[2.25rem] border border-slate-200/80 bg-white shadow-2xl shadow-indigo-950/10 grid grid-cols-1 lg:grid-cols-12 w-full">
          
          {/* Left Visual Aside (Ivy League Campus Dusk) - Visible on Laptops & Desktops (lg+) */}
          <aside className="auth-visual relative hidden lg:flex lg:col-span-5 flex-col justify-between p-8 xl:p-10 text-white min-h-[580px] overflow-hidden">
            <img src={campusLoginHero} alt="University campus at dusk" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(15,23,65,0.92)_0%,rgba(30,27,75,0.72)_44%,rgba(17,24,39,0.82)_100%)]" />
            <div className="auth-orb auth-orb-one" /><div className="auth-orb auth-orb-two" />
            
            <div className="relative z-10 flex items-center gap-3 text-sm font-semibold text-indigo-100">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10 backdrop-blur-md">
                <Layers3 className="h-4 w-4" />
              </span>
              <span>One connected campus ecosystem</span>
            </div>

            <div className="relative z-10 mt-auto max-w-md">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-50 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>BUILT FOR AMBITIOUS CAMPUSES</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black leading-[1.1] tracking-[-0.04em] text-white">
                The next great opportunity begins here.
              </h1>
              <p className="mt-3 text-xs sm:text-sm leading-relaxed text-indigo-100/90">
                A considered workspace for students, faculties, and placement teams to turn preparation into outcomes.
              </p>
              
              <div className="mt-6 grid grid-cols-3 gap-2.5">
                {[
                  ['Learn', 'academic workspace'],
                  ['Prepare', 'career workspace'],
                  ['Connect', 'placement workspace'],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-2xl border border-white/15 bg-slate-950/25 p-2.5 backdrop-blur-md text-center">
                    <div className="text-base sm:text-lg font-black tracking-tight text-white">{value}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-indigo-200/80 uppercase tracking-wide leading-tight">{label}</div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Right Form Section */}
          <section className="relative lg:col-span-7 bg-white px-5 py-6 sm:px-8 sm:py-8 xl:px-10 flex flex-col justify-center">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400" />
            <div className="mx-auto w-full max-w-lg">
              
              {/* Heading */}
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <div className="mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold uppercase tracking-[0.12em]">
                    <ActivePortalIcon className="h-3.5 w-3.5" />
                    <span>{activePortal.label} portal</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950">
                    {authMode === 'login' ? 'Welcome back.' : 'Start your journey.'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {authMode === 'login' ? 'Sign in to continue where your ambitions left off.' : 'Create a profile built for your campus role.'}
                  </p>
                </div>
                <div className="hidden rounded-2xl border border-slate-100 bg-slate-50 p-2 text-slate-400 sm:block">
                  <CircleHelp className="h-4 w-4" />
                </div>
              </div>

              {/* Portal Switcher */}
              <div className="auth-portal-switcher mb-3.5 grid grid-cols-2 gap-1.5 p-1">
                {portalOptions.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changePortal(id)}
                    className={`auth-portal-option ${portalBranch === id ? 'is-active' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Mode Tabs */}
              <div className="mb-3.5 flex items-center justify-between border-b border-slate-100">
                <div className="flex gap-4">
                  {['login', 'register'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => changeAuthMode(mode)}
                      className={`auth-mode-tab ${authMode === mode ? 'is-active' : ''}`}
                    >
                      {mode === 'login' ? 'Sign in' : 'Create account'}
                    </button>
                  ))}
                </div>
                <span className="hidden text-[11px] font-semibold text-slate-400 sm:block">Role-aware access</span>
              </div>



              {/* Role Picker */}
              <div className="mb-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">{authMode === 'register' ? 'Account type' : 'I’m signing in as'}</label>
                  <span className="text-[11px] text-slate-400">Choose your workspace</span>
                </div>
                <div className={`grid gap-1.5 ${roleOptions.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
                  {roleOptions.map(({ id, label, icon: Icon, description }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleRoleSelect(id)}
                      className={`auth-role-card ${selectedRole === id ? 'is-selected' : ''}`}
                    >
                      <span className="auth-role-icon"><Icon className="h-3.5 w-3.5" /></span>
                      <span className="min-w-0 text-left">
                        <span className="block truncate text-xs font-bold text-slate-800">{label}</span>
                        <span className="block truncate text-[10px] text-slate-400">{description}</span>
                      </span>
                      {selectedRole === id && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Feedback Alerts */}
              {errorMsg && <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{errorMsg}</div>}
              {successMsg && <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4" />{successMsg}</div>}

              {/* Input Form with zero-overlap InputField */}
              {staffRegistration ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-600">
                    Ask your administrator to create your staff account. Once it’s ready, sign in with the credentials they provide.
                  </p>
                  <button type="button" onClick={() => changeAuthMode('login')} className="auth-submit-button py-2.5">
                    <span>Go to sign in</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  {authMode === 'register' && (
                    <InputField label="Full name" icon={User}>
                      <input
                        type="text"
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleInputChange}
                        placeholder="Enter full name"
                        className={fieldClass}
                        required
                      />
                    </InputField>
                  )}

                  <InputField
                    label={
                      <span className="flex items-center justify-between">
                        <span>Email address</span>
                        {authMode === 'login' && demoEmailByRole[selectedRole] && (import.meta.env.DEV || selectedRole === 'management') && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-indigo-600"
                            disabled={isSubmitting}
                            onClick={autofillDemo}
                          >
                            {import.meta.env.DEV ? 'Demo autofill' : 'Autofill email'}
                          </button>
                        )}
                      </span>
                    }
                    icon={Mail}
                  >
                    <input
                      type="email"
                      name="email"
                      autoComplete={authMode === 'login' ? 'username' : 'email'}
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder={selectedRole === 'hr' ? 'recruiter@company.com' : 'you@university.edu'}
                      className={fieldClass}
                      required
                    />
                  </InputField>
                  {formData.email && (
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] px-1">
                      {isCollegeEmail(formData.email) ? (
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          Verified College Domain (.edu / .ac.in / .edu.in)
                        </span>
                      ) : selectedRole === 'student' ? (
                        <span className="text-amber-300 font-medium flex items-center gap-1">
                          <CircleHelp className="w-3.5 h-3.5 text-amber-300" />
                          Please use official college email (.edu, .ac.in, .edu.in)
                        </span>
                      ) : null}
                    </div>
                  )}

                  {authMode === 'register' && selectedRole === 'student' && (
                    <>
                      <InputField label="Branch / specialization" icon={GraduationCap}>
                        <select
                          name="branch"
                          aria-label="Branch / specialization"
                          value={formData.branch}
                          onChange={handleInputChange}
                          className={fieldClass}
                          required
                        >
                          <option value="" disabled>Select your branch</option>
                          {SIGNUP_BRANCHES.map((branch) => (
                            <option key={branch} value={branch}>{branch}</option>
                          ))}
                        </select>
                      </InputField>

                      {formData.branch === 'Other' && (
                        <InputField label="Enter Your Branch / Specialization" icon={GraduationCap}>
                          <input
                            type="text"
                            name="customBranch"
                            aria-label="Enter Your Branch / Specialization"
                            value={formData.customBranch || ''}
                            onChange={handleInputChange}
                            placeholder="e.g. Artificial Intelligence, Aerospace Engineering"
                            className={fieldClass}
                            required
                          />
                        </InputField>
                      )}
                    </>
                  )}

                  {authMode === 'register' && selectedRole === 'student' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <InputField label="Roll number">
                        <input
                          type="text"
                          name="rollNumber"
                          value={formData.rollNumber}
                          onChange={handleInputChange}
                          placeholder="2024/CSE/084"
                          className={`${fieldClass} no-icon`}
                        />
                      </InputField>
                      <InputField label="Graduation batch">
                        <select
                          name="batch"
                          value={formData.batch}
                          onChange={handleInputChange}
                          className={`${fieldClass} no-icon`}
                        >
                          <option value="">Choose batch</option>
                          {Array.from({ length: 7 }, (_, index) => String(new Date().getFullYear() + index)).map((year) => (
                            <option key={year} value={year}>{year}</option>
                          ))}
                        </select>
                      </InputField>
                    </div>
                  )}

                  <InputField
                    label="Password"
                    icon={Lock}
                    action={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="auth-input-action p-1"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    }
                  >
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                      value={formData.password}
                      onChange={handleInputChange}
                      placeholder="Enter your password"
                      className={`${fieldClass} has-action`}
                      required
                    />
                  </InputField>

                  {authMode === 'register' && (
                    <InputField label="Confirm password" icon={Lock}>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="confirmPassword"
                        autoComplete="new-password"
                        value={formData.confirmPassword}
                        onChange={handleInputChange}
                        placeholder="Repeat your password"
                        className={fieldClass}
                        required
                      />
                    </InputField>
                  )}

                  <div className="flex items-center justify-between pt-0.5 text-[11px] font-medium">
                    <label className="flex cursor-pointer items-center gap-2 text-slate-500">
                      <input type="checkbox" defaultChecked className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                      Keep me signed in
                    </label>
                    {authMode === 'login' && (
                      <button type="button" className="text-indigo-600 transition hover:text-indigo-800">
                        Forgot password?
                      </button>
                    )}
                  </div>

                  <button type="submit" disabled={isSubmitting} className="auth-submit-button py-2.5 disabled:opacity-75 disabled:cursor-wait">
                    <span>
                      {isSubmitting
                        ? 'Saving to database...'
                        : authMode === 'login'
                          ? `Continue as ${roleOptions.find((role) => role.id === selectedRole)?.label}`
                          : 'Create account'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}

              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[10px] leading-4 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                Protected with institution-grade security
              </p>
            </div>
          </section>

        </div>

      </div>
    </div>
  );
}

function InputField({ label, icon: Icon, action, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-700">{label}</span>
      <span className="relative block">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
        )}
        {React.cloneElement(children, {
          style: {
            paddingLeft: Icon ? '2.85rem' : '0.85rem',
            paddingRight: action ? '2.85rem' : '0.85rem',
            ...(children.props.style || {}),
          },
        })}
        {action && (
          <span className="absolute right-3 top-1/2 z-10 -translate-y-1/2 flex items-center">
            {action}
          </span>
        )}
      </span>
    </label>
  );
}
