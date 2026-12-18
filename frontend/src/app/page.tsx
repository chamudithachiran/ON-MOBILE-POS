
"use client";

import { useEffect, useState, useCallback , useRef} from "react";
import {
  ChevronRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Package,
  Receipt,
  ShieldCheck,
  Users,
  Wrench,
  LayoutDashboard,
  Smartphone as PhoneIcon,
  ShoppingCart,
  Wallet,
  Settings,
  Search,
  Menu,
  X,
  CalendarDays,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ArrowUpRight,
  MoreHorizontal,
  Plus,
  LogOut,
  ClipboardList,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import RepairManagement from "@/components/repair-management";
import ProductsManagement from "@/components/products-management";
import RepairProductsManagement from "@/components/repair-products-management";
import RepairBillingManagement from "@/components/repair-billing-management";
import CustomerBillingManagement from "@/components/customer-billing-management";
import SoftwareUpdatePanel from "@/components/software-update-panel";
import SoftwareUpdateNotification from "@/components/software-update-notification";
function formatPaymentDateTime(value: string) {
  const isSqliteUtc =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value);

  const date = new Date(
    isSqliteUtc ? value.replace(" ", "T") + "Z" : value
  );

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("en-LK");
}


function AuthScreen({
  mode,
  onSuccess,
}: {
  mode: "checking" | "unavailable" | "setup" | "login";
  onSuccess: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loginRole, setLoginRole] = useState<"OWNER" | "EMPLOYEE">("OWNER");
  const [username, setUsername] = useState("admin");

  const isSetup = mode === "setup";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (busy) return;

    if (password.length < 10) {
      setMessage("Password must contain at least 10 characters.");
      return;
    }

    if (password.length > 256) {
      setMessage("Password is too long.");
      return;
    }

    if (isSetup && password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      if (!window.desktop?.auth) {
        setMessage("Desktop application is not available.");
        return;
      }

      if (isSetup) {
        const result = await window.desktop.auth.createOwner(password);

        if (!result.success) {
          setMessage(result.message);
          return;
        }

        setPassword("");
        setConfirmPassword("");
        setMessage("Owner account created successfully. Please login.");

        window.setTimeout(() => {
          onSuccess();
        }, 1200);

        return;
      }

      if (loginRole === "EMPLOYEE" && !username.trim()) {
        setMessage("Please enter your employee username.");
        return;
      }

      const result = await window.desktop.auth.login(
  username.trim(),
  password,
  loginRole
);

      if (!result.success) {
        setMessage(result.message);
        return;
      }

      setPassword("");
      onSuccess();
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "checking") {
    return (
      <main className="auth-page">
        <section className="auth-card auth-status-card">
          <div className="auth-logo">
            <Smartphone size={30} strokeWidth={2} />
          </div>
          <h2>ON MOBILE</h2>
          <p>Checking application security...</p>
        </section>
        <style jsx global>{`
        .auth-page {
  min-height: 100vh;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 30px 20px;
  box-sizing: border-box;
  background-image:
    linear-gradient(rgba(5, 15, 35, 0.55), rgba(5, 15, 35, 0.55)),
    url("/on-mobile-shop-bg.png");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  font-family: Arial, Helvetica, sans-serif;
}
          .auth-status-card {
            text-align: center;
          }
        `}</style>
      </main>
    );
  }

  if (mode === "unavailable") {
    return (
      <main className="auth-page">
        <section className="auth-card auth-status-card">
          <div className="auth-logo">
            <Smartphone size={30} strokeWidth={2} />
          </div>
          <h1 className="auth-title">Desktop application required</h1>
          <p className="auth-description">
            Authentication is available only through the ON Mobile desktop
            application. Please open the desktop POS application.
          </p>
        </section>
        <style jsx global>{`
          .auth-page {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background:
  linear-gradient(
    135deg,
    rgba(5, 15, 35, 0.72),
    rgba(10, 35, 75, 0.48)
  ),
  url("/on-mobile-shop-bg.png");

background-size: cover;
background-position: center;
background-repeat: no-repeat;
            font-family: Arial, Helvetica, sans-serif;
          }
        `}</style>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-heading">
          <div className="auth-logo">
            <Smartphone size={30} strokeWidth={2} />
          </div>

          <h1>ON MOBILE</h1>
          <p className="auth-brand-caption">REPAIR POS SYSTEM</p>
        </div>

        <div className="auth-divider" />

        <div className="auth-welcome">
          <h2 className="auth-title">
            {isSetup ? "Create Owner Account" : "Welcome Back"}
          </h2>
          <p className="auth-description">
            {isSetup
              ? "Create your secure owner password to get started."
              : "Sign in to continue to your workspace."}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {!isSetup && (
            <>
              <div className="auth-field">
                <label>LOGIN AS</label>

                <div className="auth-role-selector">
                  <button
                    type="button"
                    disabled={busy}
                    className={`auth-role-button ${
                      loginRole === "OWNER" ? "active" : ""
                    }`}
                    onClick={() => {
                      setLoginRole("OWNER");
                      setUsername("admin");
                      setPassword("");
                      setMessage("");
                    }}
                  >
                    <ShieldCheck size={18} />
                    <span>Owner</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    className={`auth-role-button ${
                      loginRole === "EMPLOYEE" ? "active" : ""
                    }`}
                    onClick={() => {
                      setLoginRole("EMPLOYEE");
                      setUsername("");
                      setPassword("");
                      setMessage("");
                    }}
                  >
                    <Users size={18} />
                    <span>Employee</span>
                  </button>
                </div>
              </div>

              <div className="auth-field">
                <label>USERNAME</label>
                <div className="auth-input-wrap">
                  <Users size={18} />
                  <input
                   value={username}
                    
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="Enter your employee username"
                    autoComplete="username"
                    maxLength={30}
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div className="auth-field">
            <label>{isSetup ? "CREATE PASSWORD" : "PASSWORD"}</label>
            <div className="auth-input-wrap">
              <LockKeyhole size={18} />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                autoComplete={isSetup ? "new-password" : "current-password"}
                maxLength={256}
                required
              />
              <button
                type="button"
                className="auth-eye-button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div className="auth-field">
              <label>CONFIRM PASSWORD</label>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  maxLength={256}
                  required
                />
              </div>
              <p className="auth-hint">Minimum 10 characters.</p>
            </div>
          )}

          {message && (
            <div
              role="alert"
              className={`auth-message ${
                message.startsWith("Owner account created")
                  ? "success"
                  : "error"
              }`}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="auth-submit"
          >
            {busy
              ? "Please wait..."
              : isSetup
                ? "Create Owner Account"
                : "Login to Dashboard"}
            {!busy && <ChevronRight size={19} />}
          </button>
        </form>

        <div className="auth-security">
          <LockKeyhole size={14} />
          <span>Secure local authentication</span>
        </div>

        <p className="auth-footer">
          © ON MOBILE · MOBIX REPAIR POS
        </p>
      </section>

      <style jsx global>{`
        .auth-page {
          min-height: 100vh;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 30px 20px;
          box-sizing: border-box;
          background-image:
            linear-gradient(rgba(5, 15, 35, 0.55), rgba(5, 15, 35, 0.55)),
            url("/on-mobile-shop-bg.png");
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
          font-family: Arial, Helvetica, sans-serif;
        }

        .auth-card {
          width: 100%;
          max-width: 430px;
          padding: 30px;
          box-sizing: border-box;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          box-shadow: 0 20px 60px rgba(15, 35, 65, 0.09);
        }

        .auth-heading {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 7px;
        }

        .auth-logo {
          width: 56px;
          height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 17px;
          background: #2563eb;
          color: #ffffff;
          box-shadow: none;
          margin-bottom: 5px;
        }

        .auth-heading h1 {
          margin: 0;
          color: #172b4d;
          font-size: 24px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .auth-brand-caption {
          margin: 0;
          color: #64748b;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 2px;
        }

        .auth-divider {
          height: 1px;
          width: 100%;
          background: #e2e8f0;
          margin: 19px 0;
          border: 0;
        }

        .auth-welcome {
          margin-bottom: 19px;
        }

        .auth-title {
          margin: 0 0 8px;
          color: #172b4d;
          font-size: 27px;
          font-weight: 800;
        }

        .auth-description {
          margin: 0;
          color: #64748b;
          font-size: 13px;
          line-height: 1.7;
        }

        .auth-field {
          display: flex;
          flex-direction: column;
          gap: 9px;
          margin-bottom: 19px;
        }

        .auth-field label {
          color: #334155;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.8px;
        }

        .auth-role-selector {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        .auth-role-button {
          min-height: 49px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          border: 1px solid #dbe3ef;
          border-radius: 10px;
          background: #f8fafc;
          color: #64748b;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .auth-role-button.active {
          border: 1px solid #2563eb;
          background: #eff6ff;
          color: #1d4ed8;
        }

        .auth-input-wrap {
          min-height: 50px;
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 0 14px;
          border: 1px solid #dbe3ef;
          border-radius: 10px;
          background: #f8fafc;
          color: #64748b;
          box-sizing: border-box;
        }

        .auth-input-wrap:focus-within {
          border-color: #3b82f6;
          background: #ffffff;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.10);
        }

        .auth-input-wrap input {
          width: 100%;
          min-width: 0;
          height: 48px;
          border: 0;
          outline: none;
          background: transparent;
          color: #172b4d;
          font-size: 14px;
        }

        .auth-input-wrap input::placeholder {
          color: #94a3b8;
        }

        .auth-eye-button {
          display: flex;
          align-items: center;
          justify-content: center;
          border: 0;
          background: transparent;
          color: #64748b;
          cursor: pointer;
        }

        .auth-hint {
          margin: 0;
          color: #64748b;
          font-size: 11px;
        }

        .auth-submit {
          width: 100%;
          min-height: 51px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          margin-top: 8px;
          border: 0;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          font-size: 14px;
          font-weight: 800;
          cursor: pointer;
        }

        .auth-submit:hover:not(:disabled) {
          background: #1d4ed8;
        }

        .auth-submit:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .auth-message {
          padding: 12px;
          margin-bottom: 15px;
          border-radius: 9px;
          font-size: 12px;
          line-height: 1.6;
        }

        .auth-message.error {
          color: #b91c1c;
          background: #fef2f2;
          border: 1px solid #fecaca;
        }

        .auth-message.success {
          color: #15803d;
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
        }

        .auth-security {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 7px;
          margin-top: 22px;
          color: #64748b;
          font-size: 11px;
        }

        .auth-footer {
          margin: 20px 0 0;
          text-align: center;
          color: #94a3b8;
          font-size: 10px;
          letter-spacing: 0.5px;
        }

        .auth-status-card {
          text-align: center;
        }

        .auth-status-card .auth-logo {
          margin: 0 auto 18px;
        }

        .auth-status-card h2 {
          color: #172b4d;
        }

        /* Tablet Responsive */
        @media (max-width: 768px) {
          .auth-page {
            padding: 24px 18px;
          }

          .auth-card {
            max-width: 430px;
            padding: 32px;
          }
        }

        /* Mobile Responsive */
        @media (max-width: 480px) {
          .auth-page {
            min-height: 100vh;
            min-height: 100svh;
            padding: 20px 14px;
            align-items: center;
          }

          .auth-card {
            width: 100%;
            max-width: 430px;
            padding: 28px 22px;
            border-radius: 18px;
          }

          .auth-title {
            font-size: 24px;
          }

          .auth-divider {
            margin: 20px 0;
          }

          .auth-welcome {
            margin-bottom: 22px;
          }

          .auth-field {
            margin-bottom: 16px;
          }

          .auth-role-button {
            min-height: 48px;
            gap: 6px;
            font-size: 12px;
          }

          .auth-security {
            margin-top: 18px;
          }
        }

        /* Small Mobile Responsive */
        @media (max-width: 360px) {
          .auth-page {
            padding: 16px 10px;
          }

          .auth-card {
            padding: 24px 18px;
            border-radius: 16px;
          }

          .auth-heading h1 {
            font-size: 21px;
            letter-spacing: 1.5px;
          }

          .auth-title {
            font-size: 22px;
          }

          .auth-description {
            font-size: 12px;
          }

          .auth-role-selector {
            gap: 7px;
          }

          .auth-role-button {
            font-size: 11px;
          }
        }

        /* Short Screen / Landscape Responsive */
        @media (max-height: 650px) and (min-width: 481px) {
          .auth-page {
            align-items: flex-start;
            padding-top: 20px;
            padding-bottom: 20px;
          }
        }

        /* Lock Login Screen to Viewport */
        html,
        body {
          height: 100%;
          overflow: hidden;
        }

        .auth-page {
          width: 100%;
          height: 100vh;
          height: 100dvh;
          min-height: 0;
          overflow: hidden;
          overflow-x: hidden;
        }

        /* Allow scrolling only when screen height is insufficient */
        @media (max-height: 700px) {
          html,
          body {
            height: auto;
            overflow-y: auto;
          }

          .auth-page {
            height: auto;
            min-height: 100vh;
            min-height: 100svh;
            overflow-y: auto;
          }
        }
      `}</style>
    </main>
  );
}


function AuthBackground() {
  return (
    <div className="auth-background" aria-hidden="true">
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />
    </div>
  );
}

function AuthAnimations() {
  return (
    <div aria-hidden="true">
      <div className="auth-floating-phone auth-phone-one">
        <Smartphone size={52} strokeWidth={1.2} />
      </div>

      <div className="auth-floating-phone auth-phone-two">
        <Smartphone size={37} strokeWidth={1.2} />
      </div>
    </div>
  );
}

function Smartphone({
  size,
  strokeWidth,
}: {
  size: number;
  strokeWidth: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  );
}
type AuthMode = "checking" | "unavailable" | "setup" | "login" | "dashboard";

type AppUser = {
  id: string;
  username: string;
  role: "OWNER" | "EMPLOYEE";
};

type EmployeeAccount = {
  id: string;
  username: string;
  isActive: boolean;
};

function EmployeeManagement() {
  const [employees, setEmployees] = useState<EmployeeAccount[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [resetId, setResetId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  

  async function loadEmployees() {
    try {
      const employeeApi = window.desktop?.employees;
      if (!employeeApi) {
        setError("Desktop employee services are not available.");
        return;
      }
      const result = await employeeApi.list();
      setEmployees(result.map((employee) => ({
        id: employee.id,
        username: employee.username,
        isActive: employee.is_active === 1,
      })));
    } catch {
      setError("Unable to load employee accounts.");
    }
  }
  

  useEffect(() => {
    void loadEmployees();
  }, []);

  async function createEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username.trim())) {
      setError("Username must be 3-30 characters (letters, numbers, _, . or -).");
      return;
    }
    if (password.length < 10 || password.length > 256) {
      setError("Password must contain 10-256 characters.");
      return;
    }
    const employeeApi = window.desktop?.employees;
    if (!employeeApi) {
      setError("Desktop employee services are not available.");
      return;
    }
    setBusy(true);
    try {
      const result = await employeeApi.create(username.trim(), password);
      if (!result.success) {
        setError(result.message || "Could not create employee.");
        return;
      }
      setUsername("");
      setPassword("");
      setMessage(result.message || "Employee account created.");
      await loadEmployees();
    } catch {
      setError("Could not create employee account.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleEmployee(employee: EmployeeAccount) {
    const employeeApi = window.desktop?.employees;
    if (!employeeApi) {
      setError("Desktop employee services are not available.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await employeeApi.setActive(employee.id, !employee.isActive);
      if (!result.success) {
        setError(result.message || "Could not update employee account.");
        return;
      }
      setMessage(result.message || "Employee account updated.");
      await loadEmployees();
    } catch {
      setError("Could not update employee account.");
    } finally {
      setBusy(false);
    }
  }

  async function resetEmployeePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetId) return;
    if (newPassword.length < 10 || newPassword.length > 256) {
      setError("New password must contain 10-256 characters.");
      return;
    }
    const employeeApi = window.desktop?.employees;
    if (!employeeApi) {
      setError("Desktop employee services are not available.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await employeeApi.resetPassword(resetId, newPassword);
      if (!result.success) {
        setError(result.message || "Could not reset password.");
        return;
      }
      setNewPassword("");
      setResetId("");
      setMessage(result.message || "Employee password reset successfully.");
    } catch {
      setError("Could not reset employee password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dashboard-content">
      <div className="welcome-row"><div><p className="eyebrow">OWNER ACCESS</p><h3>Employee Management</h3><p className="welcome-subtitle">Create and manage employee login accounts.</p></div></div>
      {(message || error) && <p role="status" style={{ color: error ? "#dc6b6b" : "#2b9b70", marginBottom: 14 }}>{error || message}</p>}
      <section className="panel" style={{ padding: 22, marginBottom: 20 }}>
        <div className="panel-heading"><div><h4>Create Employee</h4><p>Provide a username and a secure password.</p></div><Users size={20} /></div>
        <form onSubmit={createEmployee} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginTop: 18 }}>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Employee username" minLength={3} maxLength={30} required />
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Temporary password (10+ chars)" type="password" minLength={10} maxLength={256} required />
          <button className="primary-button" type="submit" disabled={busy}><Plus size={15} /> Create Employee</button>
        </form>
      </section>
      <section className="panel" style={{ padding: 22 }}>
        <div className="panel-heading"><div><h4>Employee Accounts</h4><p>{employees.length} account(s)</p></div><Users size={20} /></div>
        <div className="table-wrap"><table><thead><tr><th>USERNAME</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
          {employees.map((employee) => <tr key={employee.id}><td><strong>{employee.username}</strong></td><td>{employee.isActive ? "Active" : "Disabled"}</td><td><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="primary-button" type="button" disabled={busy} onClick={() => void toggleEmployee(employee)}>{employee.isActive ? "Disable" : "Enable"}</button><button className="primary-button" type="button" disabled={busy} onClick={() => { setResetId(employee.id); setNewPassword(""); }}>Reset Password</button></div></td></tr>)}
          {employees.length === 0 && <tr><td colSpan={3} className="empty-row">No employee accounts yet.</td></tr>}
        </tbody></table></div>
        {resetId && <form onSubmit={resetEmployeePassword} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}><input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" minLength={10} maxLength={256} placeholder="Enter new password (10+ characters)" required /><button className="primary-button" type="submit" disabled={busy}>Save New Password</button><button className="primary-button" type="button" disabled={busy} onClick={() => setResetId("")}>Cancel</button></form>}
      </section>
    </div>
  );
}

function Dashboard({
  currentUser,
  onLogout,
  onUserUpdated,
}: {
  currentUser: AppUser;
  onLogout: () => void;
  onUserUpdated: (user: AppUser) => void;
}) {
  const isOwner = currentUser.role === "OWNER";
  const [activeModule, setActiveModule] = useState("Dashboard");

  const [hasUnsavedBillingWork, setHasUnsavedBillingWork] =
    useState(false);

  const [activeBillingOperations, setActiveBillingOperations] =
    useState(0);

  const onBillingOperationChange = useCallback(
    (active: boolean) => {
      setActiveBillingOperations((count) =>
        active ? count + 1 : Math.max(0, count - 1)
      );
    },
    []
  );

  const billingSafetyBlocked =
    activeModule !== "Dashboard" ||
    hasUnsavedBillingWork ||
    activeBillingOperations > 0;

  useEffect(() => {
    if (!isOwner) {
      return;
    }

    const api = window.desktop?.updates;

    if (!api) {
      return;
    }

    void api.setBillingSafety(billingSafetyBlocked)
      .catch((error: unknown) => {
        console.error(
          "Billing safety synchronization failed:",
          error
        );
      });

    return () => {
      void api.setBillingSafety(true)
        .catch(() => {});
    };
  }, [
    isOwner,
    billingSafetyBlocked,
    currentUser.id,
  ]);

  const updateInstallationLock = useRef(false);

  async function requestUpdateInstallation(
    version: string
  ): Promise<AppUpdateState> {
    const api = window.desktop?.updates;

    if (
      !api ||
      !isOwner ||
      billingSafetyBlocked ||
      updateInstallationLock.current
    ) {
      throw new Error(
        "Complete all active work before installing updates."
      );
    }

    updateInstallationLock.current = true;

    try {
      const confirmed = await api.setBillingSafety(false);

      if (!confirmed) {
        throw new Error("Billing safety confirmation failed.");
      }

      return await api.install(version);
    } finally {
      updateInstallationLock.current = false;
    }
  }

  function confirmBillingExit(): boolean {
    if (updateInstallationLock.current) {
      window.alert("Software update installation is in progress.");
      return false;
    }

    if (activeBillingOperations > 0) {
      window.alert(
        "A billing operation is in progress. " +
        "Please wait until it is completed."
      );
      return false;
    }

    if (!hasUnsavedBillingWork) {
      return true;
    }

    return window.confirm(
      "A billing form or operation is still active. " +
      "Leaving this screen may discard unsaved work. " +
      "Do you want to continue?"
    );
  }

  function requestModuleChange(nextModule: string): void {
    if (nextModule === activeModule) {
      return;
    }

    if (!confirmBillingExit()) {
      return;
    }

    setActiveModule(nextModule);
  }

  function requestLogout(): void {
    if (!confirmBillingExit()) {
      return;
    }

    onLogout();
  }
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(isOwner);
  const [dashboardError, setDashboardError] = useState("");
  const [dailySalesReport, setDailySalesReport] = useState<DailySalesReport | null>(null);
  const [dailySalesReportLoading, setDailySalesReportLoading] = useState(false);
  const [dailySalesReportError, setDailySalesReportError] = useState("");
  const [dailySalesFilter, setDailySalesFilter] = useState<
    "ALL" | "CUSTOMER_BILLING" | "REPAIR_BILLING" | "REPAIR_ADVANCE"
  >("ALL");

  const [salesAnalysisReport, setSalesAnalysisReport] = useState<SalesAnalysisReport | null>(null);
  const [salesAnalysisLoading, setSalesAnalysisLoading] = useState(false);
  const [salesAnalysisError, setSalesAnalysisError] = useState("");
  const [salesAnalysisPreset, setSalesAnalysisPreset] = useState<"LAST_7_DAYS" | "LAST_30_DAYS" | "THIS_MONTH" | "CUSTOM">("LAST_30_DAYS");
  const [salesAnalysisStartDate, setSalesAnalysisStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const [salesAnalysisEndDate, setSalesAnalysisEndDate] = useState(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const [salesAnalysisGranularity, setSalesAnalysisGranularity] = useState<SalesAnalysisGranularity>("DAILY");
  const [salesAnalysisSourceFilter, setSalesAnalysisSourceFilter] = useState("ALL");
  const [salesAnalysisMethodFilter, setSalesAnalysisMethodFilter] = useState("ALL");
  const [salesAnalysisReceiverFilter, setSalesAnalysisReceiverFilter] = useState("ALL");

  const [showOwnerAccountModal, setShowOwnerAccountModal] = useState(false);
  const [ownerUsername, setOwnerUsername] = useState(currentUser.username);
  const [ownerPassword, setOwnerPassword] = useState("");
  const [ownerConfirmPassword, setOwnerConfirmPassword] = useState("");
  const [ownerAccountSaving, setOwnerAccountSaving] = useState(false);
  const [ownerAccountMessage, setOwnerAccountMessage] = useState("");
  const [ownerAccountError, setOwnerAccountError] = useState(false);

  
  async function handleOwnerCredentialsUpdate() {
    const cleanUsername = ownerUsername.trim();

    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername)) {
      setOwnerAccountError(true);
      setOwnerAccountMessage("Username must be 3-30 valid characters.");
      return;
    }

    if (ownerPassword.length < 10 || ownerPassword.length > 256) {
      setOwnerAccountError(true);
      setOwnerAccountMessage("Password must contain 10-256 characters.");
      return;
    }

    if (ownerPassword !== ownerConfirmPassword) {
      setOwnerAccountError(true);
      setOwnerAccountMessage("Passwords do not match.");
      return;
    }

    setOwnerAccountSaving(true);
    setOwnerAccountError(false);
    setOwnerAccountMessage("");

    try {
      const authApi = window.desktop?.auth;

      if (!authApi?.updateOwnerCredentials) {
        throw new Error("Owner account service is not available.");
      }

      const result = await authApi.updateOwnerCredentials(
        cleanUsername,
        ownerPassword
      );

      if (!result.success || !result.user) {
        throw new Error(result.message || "Unable to update Owner account.");
      }

      onUserUpdated(result.user);
      setOwnerUsername(result.user.username);
      setOwnerPassword("");
      setOwnerConfirmPassword("");
      setOwnerAccountError(false);
      setOwnerAccountMessage("Owner account updated successfully.");
    } catch (error) {
      setOwnerAccountError(true);
      setOwnerAccountMessage(
        error instanceof Error
          ? error.message
          : "Unable to update Owner account."
      );
    } finally {
      setOwnerAccountSaving(false);
    }
  }

  useEffect(() => {
    if (!isOwner || activeModule !== "Dashboard") return;

    let cancelled = false;

    const loadDashboardSummary = async () => {
      try {
        const dashboardApi = window.desktop?.dashboard;

        if (!dashboardApi?.summary) {
          throw new Error("Dashboard data service is not available.");
        }

        const summary = await dashboardApi.summary();
        console.log("LIVE DASHBOARD SUMMARY:", summary);

        if (!cancelled) {
          setDashboardSummary(summary);
          setDashboardError("");
        }
      } catch {
        if (!cancelled) {
          setDashboardError(
            "Unable to load live dashboard data. Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setDashboardLoading(false);
        }
      }
    };

    setDashboardLoading(dashboardSummary === null);

    // Initial load
    void loadDashboardSummary();

    // Realtime updates from Electron main process
    const unsubscribe = window.desktop?.dashboard.onUpdated(() => {
      void loadDashboardSummary();
    });

    // Fallback refresh every 15 seconds
    const refreshInterval = window.setInterval(() => {
      void loadDashboardSummary();
    }, 15000);

    return () => {
      cancelled = true;
      unsubscribe?.();
      window.clearInterval(refreshInterval);
    };
  }, [isOwner, activeModule]);

  useEffect(() => {
    if (!isOwner || activeModule !== "Daily Sales Report") return;

    let cancelled = false;

    async function loadDailySalesReport() {
      setDailySalesReportLoading(true);
      setDailySalesReportError("");

      try {
        const reportApi = window.desktop?.dashboard;

        if (!reportApi?.dailySalesReport) {
          throw new Error("Daily Sales Report service is not available.");
        }

        const report = await reportApi.dailySalesReport();

        if (!cancelled) {
          setDailySalesReport(report);
        }
      } catch (error) {
        if (!cancelled) {
          setDailySalesReportError(
            error instanceof Error
              ? error.message
              : "Unable to load Daily Sales Report."
          );
        }
      } finally {
        if (!cancelled) {
          setDailySalesReportLoading(false);
        }
      }
    }

    void loadDailySalesReport();

    return () => {
      cancelled = true;
    };
  }, [isOwner, activeModule]);

  useEffect(() => {
    if (!isOwner || activeModule !== "Sales Analysis") return;

    let cancelled = false;

    async function loadSalesAnalysis() {
      setSalesAnalysisLoading(true);
      setSalesAnalysisError("");

      try {
        const reportApi = window.desktop?.dashboard;

        if (!reportApi?.salesAnalysis) {
          throw new Error("Sales Analysis service is not available.");
        }

        const report = await reportApi.salesAnalysis(
          salesAnalysisStartDate,
          salesAnalysisEndDate,
          salesAnalysisGranularity
        );

        if (!cancelled) {
          setSalesAnalysisReport(report);
        }
      } catch (error) {
        if (!cancelled) {
          setSalesAnalysisError(
            error instanceof Error
              ? error.message
              : "Unable to load Sales Analysis."
          );
        }
      } finally {
        if (!cancelled) {
          setSalesAnalysisLoading(false);
        }
      }
    }

    void loadSalesAnalysis();

    return () => {
      cancelled = true;
    };
  }, [
    isOwner,
    activeModule,
    salesAnalysisStartDate,
    salesAnalysisEndDate,
    salesAnalysisGranularity,
  ]);

  const ownerNavItems = [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Repair Management", icon: Wrench },
    { label: "Products / Items", icon: Package },
    { label: "Repair Products", icon: Package },
    { label: "Repair Billing", icon: Receipt },
    { label: "Customer Billing", icon: ShoppingCart },
    { label: "Employee Management", icon: Users },
    { label: "Sales Analysis", icon: TrendingUp },
  ];

  const employeeNavItems = [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Products / Items", icon: Package },
    { label: "Repair Billing", icon: Receipt },
    { label: "Customer Billing", icon: ShoppingCart },
  ];

  const navItems = isOwner ? ownerNavItems : employeeNavItems;

  const filteredRepairs = (dashboardSummary?.recentRepairs ?? []).filter((repair) =>
    `${repair.id} ${repair.customerName} ${repair.device}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredDailySalesPayments = (dailySalesReport?.payments ?? []).filter(
    (payment) =>
      dailySalesFilter === "ALL" || payment.source === dailySalesFilter
  );
  const getSalesAnalysisMethodCategory = (method: string) => {
    const normalized = method.trim().toLowerCase().replace(/[_-]+/g, " ");

    if (normalized === "cash") return "Cash";
    if (normalized.includes("card")) return "Card";
    if (normalized.includes("bank") || normalized.includes("transfer")) return "Bank Transfer";
    return "Other";
  };

  const salesAnalysisPayments = salesAnalysisReport?.payments ?? [];

  const filteredSalesAnalysisPayments = salesAnalysisPayments.filter((payment) => {
    const sourceMatches =
      salesAnalysisSourceFilter === "ALL" ||
      payment.source === salesAnalysisSourceFilter;

    const methodMatches =
      salesAnalysisMethodFilter === "ALL" ||
      getSalesAnalysisMethodCategory(payment.paymentMethod || "") === salesAnalysisMethodFilter;

    const receiverMatches =
      salesAnalysisReceiverFilter === "ALL" ||
      payment.receivedBy === salesAnalysisReceiverFilter;

    return sourceMatches && methodMatches && receiverMatches;
  });

  const salesAnalysisMethodTotals = ["Cash", "Card", "Bank Transfer", "Other"].map((method) => ({
    method,
    amount: salesAnalysisPayments
      .filter((payment) => getSalesAnalysisMethodCategory(payment.paymentMethod || "") === method)
      .reduce((total, payment) => total + Number(payment.amount || 0), 0),
  }));

  const salesAnalysisReceivers = Array.from(
    new Set(salesAnalysisPayments.map((payment) => payment.receivedBy).filter(Boolean))
  ).sort();

  const formatCurrency = (amount: number) =>
    `Rs. ${Number(amount || 0).toLocaleString("en-LK")}`;

  const repairOverview = dashboardSummary?.repairOverview;
  const overviewTotal = repairOverview
    ? repairOverview.received + repairOverview.repairing + repairOverview.waitingForParts + repairOverview.completed
    : 0;
  const progressWidth = (count: number) =>
    overviewTotal > 0 ? `${(count / overviewTotal) * 100}%` : "0%";


  const today = new Date().toLocaleDateString("en-LK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="pos-shell">
      {mobileOpen && (
        <button
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <PhoneIcon size={23} />
          </div>

          <div>
            <h1>ON MOBILE</h1>
            <span>REPAIR POS SYSTEM</span>
          </div>

          <button
            className="mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        <p className="sidebar-label">MAIN MENU</p>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.label}
                className={`nav-item ${
                  activeModule === item.label ? "active" : ""
                }`}
                onClick={() => {
                  requestModuleChange(item.label);
                  setMobileOpen(false);
                }}
              >
                <Icon size={18} />
                <span>{item.label}</span>

                {activeModule === item.label && (
                  <span className="active-indicator" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sync-card">
            <div className="sync-top">
              <span className="sync-dot" />
              Local Database
              <span className="sync-status">READY</span>
            </div>

            <p>
  Your shop data is stored locally. Cloud synchronization
  will be added in a future update.
</p>
          </div>

          <div className="sidebar-footer">
            <div className="owner-avatar">ON</div>

            <div className="owner-info">
              <strong>{currentUser.username}</strong>
              <span>{isOwner ? "Shop Owner" : "Employee"}</span>
            </div>

            {isOwner && (
              <button
                className="row-more"
                onClick={() => {
                  setOwnerUsername(currentUser.username);
                  setOwnerPassword("");
                  setOwnerConfirmPassword("");
                  setOwnerAccountMessage("");
                  setOwnerAccountError(false);
                  setShowOwnerAccountModal(true);
                }}
                title="Account Settings"
                aria-label="Account Settings"
              >
                <Settings size={17} />
              </button>
            )}

            <button
              className="row-more"
              onClick={requestLogout}
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>

            <div>
              <div className="breadcrumb">
                ON MOBILE <ChevronRight size={12} /> {activeModule}
              </div>

              <h2>{activeModule}</h2>
            </div>
          </div>

          <div className="topbar-right">
            {isOwner && (
              <SoftwareUpdateNotification
                key={currentUser.id}
                onViewUpdate={() => requestModuleChange("Dashboard")}
              />
            )}
  <div className="system-indicator">
    <span className="online-dot" />
    Desktop Mode
  </div>

  <button
    className="top-logout-button"
    onClick={requestLogout}
    title="Logout"
  >
    <LogOut size={17} />
    <span>Logout</span>
  </button>

  <div className="top-avatar">ON</div>
</div>
        </header>

               {activeModule === "Employee Management" && isOwner ? (
          <EmployeeManagement />
        ) : activeModule === "Repair Management" && isOwner ? (
  <RepairManagement isOwner={isOwner} />
        ) : activeModule === "Repair Products" && isOwner ? (
          <RepairProductsManagement isOwner={isOwner} />
        ) : activeModule === "Products / Items" ? (
          <ProductsManagement isOwner={isOwner} />
        ) : activeModule === "Repair Billing" ? (
          <RepairBillingManagement isOwner={isOwner} onBillingWorkChange={setHasUnsavedBillingWork} onBillingOperationChange={onBillingOperationChange} />
        ) : activeModule === "Customer Billing" ? (
          <CustomerBillingManagement isOwner={isOwner} onBillingWorkChange={setHasUnsavedBillingWork} onBillingOperationChange={onBillingOperationChange} />
        ) : activeModule === "Sales Analysis" && isOwner ? (
  <div className="dashboard-content">
    <div className="welcome-row">
      <div>
        <p className="eyebrow">OWNER REPORT</p>
        <h3>Sales Analysis</h3>
        <p className="welcome-subtitle">Sales and payment collection analysis.</p>
      </div>
      <div className="date-chip">
        <CalendarDays size={16} />
        {salesAnalysisStartDate} - {salesAnalysisEndDate}
      </div>
    </div>

    <button
      className="primary-button"
      onClick={() => requestModuleChange("Dashboard")}
      style={{ marginBottom: "20px" }}
    >
      <LayoutDashboard size={15} />
      Back to Dashboard
    </button>

    <section className="panel" style={{ marginBottom: "20px" }}>
      <div className="panel-header">
        <div>
          <h3>Date Range</h3>
          <p className="welcome-subtitle">Choose the period to analyze.</p>
        </div>
      </div>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
        {[
          { label: "Last 7 Days", value: "LAST_7_DAYS" },
          { label: "Last 30 Days", value: "LAST_30_DAYS" },
          { label: "This Month", value: "THIS_MONTH" },
        ].map((preset) => (
          <button
            key={preset.value}
            className={salesAnalysisPreset === preset.value ? "primary-button" : "secondary-button"}
            onClick={() => {
              const end = new Date();
              const start = new Date();
              if (preset.value === "LAST_7_DAYS") start.setDate(start.getDate() - 6);
              if (preset.value === "LAST_30_DAYS") start.setDate(start.getDate() - 29);
              if (preset.value === "THIS_MONTH") start.setDate(1);
              const toInput = (date: Date) =>
                `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
              setSalesAnalysisPreset(preset.value as typeof salesAnalysisPreset);
              setSalesAnalysisStartDate(toInput(start));
              setSalesAnalysisEndDate(toInput(end));
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", marginTop: "16px" }}>
        <label>
          Start Date
          <input
            type="date"
            value={salesAnalysisStartDate}
            onChange={(event) => {
              setSalesAnalysisPreset("CUSTOM");
              setSalesAnalysisStartDate(event.target.value);
            }}
          />
        </label>
        <label>
          End Date
          <input
            type="date"
            value={salesAnalysisEndDate}
            min={salesAnalysisStartDate}
            onChange={(event) => {
              setSalesAnalysisPreset("CUSTOM");
              setSalesAnalysisEndDate(event.target.value);
            }}
          />
        </label>
      </div>
    </section>

    <div className="stats-grid">
      <div className="stat-card">
        <div className="stat-top">Total Collected<div className="stat-icon blue"><Wallet size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.totalReceived ?? 0)}</strong>
        <div className="stat-bottom">Selected date range</div>
      </div>
      <div className="stat-card">
        <div className="stat-top">
          All Profit
          <div className="stat-icon green">
            <TrendingUp size={19} />
          </div>
        </div>
        <strong className="stat-value">
          {salesAnalysisLoading
            ? "Loading..."
            : salesAnalysisError || !salesAnalysisReport
              ? "Not available"
              : formatCurrency(salesAnalysisReport.allProfit)}
        </strong>
        <div className="stat-bottom">
          Selected date range bill profit
        </div>
        {!salesAnalysisLoading && !salesAnalysisError &&
          (salesAnalysisReport?.allProfitMissingCostItemCount ?? 0) > 0 && (
            <div style={{ color: "#b45309", fontSize: 11, marginTop: 6 }}>
              Partial profit: historical cost data missing
            </div>
          )}
      </div>

      <div className="stat-card">
        <div className="stat-top">Today's Sales<div className="stat-icon green"><CalendarDays size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.todaySales ?? 0)}</strong>
        <div className="stat-bottom">Payments received today</div>
      </div>
      <div className="stat-card">
        <div className="stat-top">Monthly Sales<div className="stat-icon purple"><TrendingUp size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.monthlySales ?? 0)}</strong>
        <div className="stat-bottom">Payments received this month</div>
      </div>
      <div className="stat-card">
        <div className="stat-top">Customer Billing<div className="stat-icon blue"><ShoppingCart size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.customerBilling ?? 0)}</strong>
        <div className="stat-bottom">Selected date range</div>
      </div>
      <div className="stat-card">
        <div className="stat-top">Repair Billing<div className="stat-icon purple"><Receipt size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.repairBilling ?? 0)}</strong>
        <div className="stat-bottom">Selected date range</div>
      </div>
      <div className="stat-card">
        <div className="stat-top">Repair Advances<div className="stat-icon green"><Wallet size={19} /></div></div>
        <strong className="stat-value">{formatCurrency(salesAnalysisReport?.repairAdvances ?? 0)}</strong>
        <div className="stat-bottom">Selected date range</div>
      </div>
    </div>

    <section className="panel" style={{ marginTop: "24px" }}>
      <div className="panel-header">
        <div>
          <h3>Sales Trend</h3>
          <p className="welcome-subtitle">Payment collection over time.</p>
        </div>
        <select
          value={salesAnalysisGranularity}
          onChange={(event) => setSalesAnalysisGranularity(event.target.value as SalesAnalysisGranularity)}
          aria-label="Sales chart grouping"
        >
          <option value="DAILY">Daily</option>
          <option value="WEEKLY">Weekly</option>
          <option value="MONTHLY">Monthly</option>
        </select>
      </div>
      <div style={{ width: "100%", height: "300px" }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={salesAnalysisReport?.trend ?? []}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" />
            <YAxis />
            <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
            <Area type="monotone" dataKey="amount" name="Collected" stroke="#2563eb" fill="#93c5fd" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>

    <section className="panel" style={{ marginTop: "24px" }}>
      <div className="panel-header">
        <div>
          <h3>Payment Method Breakdown</h3>
          <p className="welcome-subtitle">Collection by payment method.</p>
        </div>
      </div>
      <div className="stats-grid">
        {salesAnalysisMethodTotals.map((item) => (
          <div className="stat-card" key={item.method}>
            <div className="stat-top">{item.method}</div>
            <strong className="stat-value">{formatCurrency(item.amount)}</strong>
          </div>
        ))}
      </div>
      <div style={{ width: "100%", height: "260px", marginTop: "16px" }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={salesAnalysisMethodTotals.filter((item) => item.amount > 0)} dataKey="amount" nameKey="method" cx="50%" cy="50%" outerRadius={90} label />
            <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </section>

    <section className="panel" style={{ marginTop: "24px" }}>
      <div className="panel-header">
        <div>
          <h3>Payment History</h3>
          <p className="welcome-subtitle">{filteredSalesAnalysisPayments.length} payment records</p>
        </div>
      </div>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "18px" }}>
        <select value={salesAnalysisSourceFilter} onChange={(event) => setSalesAnalysisSourceFilter(event.target.value)} aria-label="Filter payment source">
          <option value="ALL">All Sources</option>
          <option value="CUSTOMER_BILLING">Customer Billing</option>
          <option value="REPAIR_BILLING">Repair Billing</option>
          <option value="REPAIR_ADVANCE">Repair Advances</option>
        </select>
        <select value={salesAnalysisMethodFilter} onChange={(event) => setSalesAnalysisMethodFilter(event.target.value)} aria-label="Filter payment method">
          <option value="ALL">All Methods</option>
          <option value="Cash">Cash</option>
          <option value="Card">Card</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Other">Other</option>
        </select>
        <select value={salesAnalysisReceiverFilter} onChange={(event) => setSalesAnalysisReceiverFilter(event.target.value)} aria-label="Filter received by">
          <option value="ALL">All Receivers</option>
          {salesAnalysisReceivers.map((receiver) => (
            <option key={receiver} value={receiver}>{receiver}</option>
          ))}
        </select>
      </div>

      {salesAnalysisLoading ? (
        <div className="empty-row">Loading Sales Analysis...</div>
      ) : salesAnalysisError ? (
        <div className="dashboard-note" role="alert">
          <AlertTriangle size={14} />
          {salesAnalysisError}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>REFERENCE</th>
                <th>SOURCE</th>
                <th>CUSTOMER</th>
                <th>DEVICE</th>
                <th>DATE / TIME</th>
                <th>METHOD</th>
                <th>RECEIVED BY</th>
                <th>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {filteredSalesAnalysisPayments.map((payment) => (
                <tr key={`${payment.source}-${payment.id}`}>
                  <td>{payment.reference}</td>
                  <td>{payment.source === "CUSTOMER_BILLING" ? "Customer Billing" : payment.source === "REPAIR_BILLING" ? "Repair Billing" : "Repair Advance"}</td>
                  <td>{payment.customerName}</td>
                  <td>{payment.device || "—"}</td>
                  <td>{formatPaymentDateTime(payment.createdAt)}</td>
                  <td>{payment.paymentMethod}</td>
                  <td>{payment.receivedBy}</td>
                  <td className="amount-cell">{formatCurrency(payment.amount)}</td>
                </tr>
              ))}
              {filteredSalesAnalysisPayments.length === 0 && (
                <tr><td colSpan={8} className="empty-row">No payments found for this selection.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </div>
        ) : activeModule === "Daily Sales Report" && isOwner ? (
  <div className="dashboard-content">
    <div className="welcome-row">
      <div>
        <p className="eyebrow">OWNER REPORT</p>
        <h3>Daily Sales Report</h3>
        <p className="welcome-subtitle">Today's payment collection details.</p>
      </div>

      <div className="date-chip">
        <CalendarDays size={16} />
        {today}
      </div>
    </div>

    <button
      className="primary-button"
      onClick={() => requestModuleChange("Dashboard")}
      style={{ marginBottom: "20px" }}
    >
      <LayoutDashboard size={15} />
      Back to Dashboard
    </button>

    <div className="stats-grid">
      <div className="stat-card">
        <div className="stat-top">
          Total Received
          <div className="stat-icon blue"><Wallet size={19} /></div>
        </div>
        <strong className="stat-value">
          {formatCurrency(dailySalesReport?.totalReceived ?? 0)}
        </strong>
        <div className="stat-bottom">All payments received today</div>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          Customer Billing
          <div className="stat-icon purple"><ShoppingCart size={19} /></div>
        </div>
        <strong className="stat-value">
          {formatCurrency(dailySalesReport?.customerBilling ?? 0)}
        </strong>
        <div className="stat-bottom">Customer bill payments</div>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          Repair Billing
          <div className="stat-icon blue"><Receipt size={19} /></div>
        </div>
        <strong className="stat-value">
          {formatCurrency(dailySalesReport?.repairBilling ?? 0)}
        </strong>
        <div className="stat-bottom">Repair bill payments</div>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          Repair Advances
          <div className="stat-icon green"><Wallet size={19} /></div>
        </div>
        <strong className="stat-value">
          {formatCurrency(dailySalesReport?.repairAdvances ?? 0)}
        </strong>
        <div className="stat-bottom">Repair advance payments</div>
      </div>
    </div>

    <section className="panel" style={{ marginTop: "24px" }}>
      <div className="panel-header">
        <div>
          <h3>Payment History</h3>
          <p className="welcome-subtitle">
            {filteredDailySalesPayments.length} payment records
          </p>
        </div>

        <select
          value={dailySalesFilter}
          onChange={(event) =>
            setDailySalesFilter(
              event.target.value as typeof dailySalesFilter
            )
          }
          aria-label="Filter payment source"
        >
          <option value="ALL">All Payments</option>
          <option value="CUSTOMER_BILLING">Customer Billing</option>
          <option value="REPAIR_BILLING">Repair Billing</option>
          <option value="REPAIR_ADVANCE">Repair Advances</option>
        </select>
      </div>

      {dailySalesReportLoading ? (
        <div className="empty-row">Loading Daily Sales Report...</div>
      ) : dailySalesReportError ? (
        <div className="dashboard-note" role="alert">
          <AlertTriangle size={14} />
          {dailySalesReportError}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>REFERENCE</th>
                <th>SOURCE</th>
                <th>CUSTOMER</th>
                <th>DEVICE</th>
                <th>DATE / TIME</th>
                <th>METHOD</th>
                <th>RECEIVED BY</th>
                <th>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {filteredDailySalesPayments.map((payment) => (
                <tr key={`${payment.source}-${payment.id}`}>
                  <td>{payment.reference}</td>
                  <td>
                    {payment.source === "CUSTOMER_BILLING"
                      ? "Customer Billing"
                      : payment.source === "REPAIR_BILLING"
                        ? "Repair Billing"
                        : "Repair Advance"}
                  </td>
                  <td>{payment.customerName}</td>
                  <td>{payment.device || "—"}</td>
                  <td>
                    {formatPaymentDateTime(payment.createdAt)}
                  </td>
                  <td>{payment.paymentMethod}</td>
                  <td>{payment.receivedBy}</td>
                  <td className="amount-cell">
                    {formatCurrency(payment.amount)}
                  </td>
                </tr>
              ))}

              {filteredDailySalesPayments.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty-row">
                    No payments found for this selection today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </div>
) : activeModule === "Dashboard" && !isOwner ? (
  <div className="dashboard-content employee-dashboard">
    <div className="welcome-row employee-welcome-row">
      <div className="employee-welcome-text">
        <p className="eyebrow">EMPLOYEE WORKSPACE</p>
        <h3>Welcome back, {currentUser.username}!</h3>
        <p className="welcome-subtitle">
          Choose a task to continue working.
        </p>
      </div>

      <div className="date-chip employee-date-chip">
        <CalendarDays size={16} />
        {today}
      </div>
    </div>

    <div className="stats-grid employee-stats-grid">
      <button
        className="stat-card employee-action-card"
        onClick={() => requestModuleChange("Repair Billing")}
        style={{ textAlign: "left", cursor: "pointer" }}
      >
        <div className="stat-top">
          Repair Billing
          <div className="stat-icon blue">
            <Receipt size={19} />
          </div>
        </div>
        <strong className="stat-value">Open Billing</strong>
        <div className="stat-bottom">Create a repair bill</div>
      </button>

      <button
        className="stat-card employee-action-card"
        onClick={() => requestModuleChange("Customer Billing")}
        style={{ textAlign: "left", cursor: "pointer" }}
      >
        <div className="stat-top">
          Customer Billing
          <div className="stat-icon purple">
            <ShoppingCart size={19} />
          </div>
        </div>
        <strong className="stat-value">Open Billing</strong>
        <div className="stat-bottom">Open customer billing</div>
      </button>

      <button
        className="stat-card employee-action-card"
        onClick={() => requestModuleChange("Products / Items")}
        style={{ textAlign: "left", cursor: "pointer" }}
      >
        <div className="stat-top">
          Products / Items
          <div className="stat-icon green">
            <Package size={19} />
          </div>
        </div>
        <strong className="stat-value">View Products</strong>
        <div className="stat-bottom">
          View products and available stock
        </div>
      </button>
    </div>

    <div className="dashboard-note employee-dashboard-note">
      <ShieldCheck size={14} />
      You are signed in with employee access. Owner-only information and
      management modules are hidden.
    </div>
  </div>
) : activeModule === "Dashboard" ? (
  <div className="dashboard-content owner-dashboard">
            {isOwner && (
              <SoftwareUpdatePanel
                canInstall={!billingSafetyBlocked}
                onInstall={requestUpdateInstallation}
              />
            )}
            <div className="welcome-row">
              <div>
                <p className="eyebrow">SHOP OVERVIEW</p>
                <h3>Welcome back, {currentUser.username}!</h3>
                <p className="welcome-subtitle">
                  Here is what is happening at your shop today.
                </p>
              </div>

              <div className="date-chip">
                <CalendarDays size={16} />
                {today}
              </div>
            </div>

            <div className="stats-grid">
              <button type="button" className="stat-card" onClick={() => requestModuleChange("Daily Sales Report")} style={{ width: "100%", textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }}>
                <div className="stat-top">
                  Today's Sales
                  <div className="stat-icon blue">
                    <Wallet size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary ? "Loading..." : formatCurrency(dashboardSummary?.todaySales ?? 0)}
                </strong>
                <div className="stat-bottom">
                  <TrendingUp size={13} className="stat-direction up" />
                  Payments received today
                </div>
              </button>

              <div className="stat-card">
                <div className="stat-top">
                  Today Profit
                  <div className="stat-icon green">
                    <TrendingUp size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary
                    ? "Loading..."
                    : dashboardSummary
                      ? formatCurrency(dashboardSummary.todayProfit)
                      : "Not available"}
                </strong>
                <div className="stat-bottom">
                  Today's bill profit
                </div>
                {(dashboardSummary?.todayProfitMissingCostItemCount ?? 0) > 0 && (
                  <div style={{ color: "#b45309", fontSize: 11, marginTop: 6 }}>
                    Partial profit: historical cost data missing
                  </div>
                )}
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  Monthly Sales
                  <div className="stat-icon green">
                    <CalendarDays size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary ? "Loading..." : formatCurrency(dashboardSummary?.monthlySales ?? 0)}
                </strong>
                <div className="stat-bottom">
                  <TrendingUp size={13} className="stat-direction up" />
                  Payments received this month
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  Active Repairs
                  <div className="stat-icon purple">
                    <Wrench size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary ? "..." : dashboardSummary?.activeRepairs ?? 0}
                </strong>
                <div className="stat-bottom">Currently in progress</div>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  Completed Today
                  <div className="stat-icon green">
                    <ShieldCheck size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary ? "..." : dashboardSummary?.completedRepairsToday ?? 0}
                </strong>
                <div className="stat-bottom">Repairs completed today</div>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  Pending Payments
                  <div className="stat-icon orange">
                    <Receipt size={19} />
                  </div>
                </div>
                <strong className="stat-value">
                  {dashboardLoading && !dashboardSummary ? "Loading..." : formatCurrency(dashboardSummary?.pendingPayments ?? 0)}
                </strong>
                <div className="stat-bottom">
                  <TrendingDown size={13} className="stat-direction down" />
                  Outstanding balance
                </div>
              </div>
            </div>

            <div className="middle-grid">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h4>Repair Overview</h4>
                    <p>Current repair status summary</p>
                  </div>

                  <ClipboardList size={20} color="#7185a3" />
                </div>

                <div className="repair-total">
                  <div>
                    <strong>{dashboardLoading && !dashboardSummary ? "..." : repairOverview?.totalActive ?? 0}</strong>
                    <span>Total active repairs</span>
                  </div>
                  <div className="stat-icon blue">
                    <Wrench size={21} />
                  </div>
                </div>

                <div className="repair-progress">
                  <span className="progress-received" style={{ width: progressWidth(repairOverview?.received ?? 0) }} />
                  <span className="progress-repairing" style={{ width: progressWidth(repairOverview?.repairing ?? 0) }} />
                  <span className="progress-waiting" style={{ width: progressWidth(repairOverview?.waitingForParts ?? 0) }} />
                  <span className="progress-completed" style={{ width: progressWidth(repairOverview?.completed ?? 0) }} />
                </div>

                <div className="repair-legend">
                  <span>
                    <i className="legend-dot received" />
                    Received <b>{repairOverview?.received ?? 0}</b>
                  </span>
                  <span>
                    <i className="legend-dot repairing" />
                    Repairing <b>{repairOverview?.repairing ?? 0}</b>
                  </span>
                  <span>
                    <i className="legend-dot waiting" />
                    Waiting <b>{repairOverview?.waitingForParts ?? 0}</b>
                  </span>
                  <span>
                    <i className="legend-dot completed" />
                    Completed <b>{repairOverview?.completed ?? 0}</b>
                  </span>
                </div>

                <div className="overview-footer">
                  <span>Live repair status summary</span>
                  <span>{dashboardLoading && !dashboardSummary ? "Loading" : "Live"}</span>
                </div>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h4>Low Stock Alert</h4>
                    <p>Items that need restocking</p>
                  </div>

                  <div className="alert-icon">
                    <AlertTriangle size={18} />
                  </div>
                </div>

                <div className="stock-list">
                  {dashboardSummary?.lowStockProducts.map((product) => (
                    <div className="stock-row" key={product.id}>
                      <div className="stock-item-icon">
                        <Package size={17} />
                      </div>
                      <div className="stock-item-info">
                        <strong>{product.name}</strong>
                        <span>{product.productCode}</span>
                      </div>
                      <div className="stock-quantity">
                        <strong>{product.stockQuantity.toString().padStart(2, "0")}</strong>
                        <span>Remaining</span>
                      </div>
                    </div>
                  ))}

                  {!dashboardLoading && (dashboardSummary?.lowStockProducts.length ?? 0) === 0 && (
                    <p className="empty-row">No out-of-stock products.</p>
                  )}
                  {dashboardLoading && !dashboardSummary && (
                    <p className="empty-row">Loading stock information...</p>
                  )}
                </div>

                <button
                  className="stock-link"
                  onClick={() => requestModuleChange("Products / Items")}
                >
                  View Products <ArrowUpRight size={13} />
                </button>
              </section>
            </div>
                           <div className="dashboard-charts-grid">
              {/* Sales Trend */}
              <section className="panel dashboard-chart-panel">
                <div className="panel-heading">
                  <div>
                    <h4>Sales Trend</h4>
                    <p>Payment income over the last 7 days</p>
                  </div>
                  <div className="chart-heading-icon sales-chart-icon">
                    <TrendingUp size={18} />
                  </div>
                </div>

                <div className="dashboard-chart-container">
                  {(dashboardSummary?.salesTrend.length ?? 0) > 0 ? (
                    <ResponsiveContainer width="100%" height={260}>
                      <AreaChart
                        data={dashboardSummary?.salesTrend ?? []}
                        margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="salesChartGradient"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#2563eb"
                              stopOpacity={0.28}
                            />
                            <stop
                              offset="100%"
                              stopColor="#2563eb"
                              stopOpacity={0.02}
                            />
                          </linearGradient>
                        </defs>

                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#e5e7eb"
                        />

                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          dy={10}
                        />

                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          tickFormatter={(value) =>
                            Number(value).toLocaleString("en-LK")
                          }
                          width={65}
                        />

                        <Tooltip
                          formatter={(value) =>
                            formatCurrency(Number(value ?? 0))
                          }
                          contentStyle={{
                            borderRadius: 10,
                            border: "1px solid #e5e7eb",
                            fontSize: 12,
                          }}
                        />

                        <Area
                          type="monotone"
                          dataKey="amount"
                          name="Sales"
                          stroke="#2563eb"
                          strokeWidth={3}
                                                    fill="url(#salesChartGradient)"
                          dot={{
                            r: 5,
                            fill: "#2563eb",
                            stroke: "#ffffff",
                            strokeWidth: 2,
                          }}
                          activeDot={{
                            r: 7,
                            fill: "#2563eb",
                            stroke: "#ffffff",
                            strokeWidth: 2,
                          }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                    
                    
                  ) : (
                    <div className="chart-empty-state">
                      {dashboardLoading
                        ? "Loading sales data..."
                        : "No sales data available for the last 7 days."}
                    </div>
                  )}
                </div>
              </section>

              {/* Payment Breakdown */}
              <section className="panel dashboard-chart-panel">
                <div className="panel-heading">
                  <div>
                    <h4>Payment Breakdown</h4>
                    <p>Payments received over the last 7 days</p>
                  </div>
                  <div className="chart-heading-icon payment-chart-icon">
                    <Wallet size={18} />
                  </div>
                </div>

                <div className="dashboard-chart-container">
                  {(dashboardSummary?.paymentBreakdown.length ?? 0) > 0 ? (
                    <>
                    <ResponsiveContainer width="100%" height={260}>
                      <PieChart>
                        <Pie
                          data={dashboardSummary?.paymentBreakdown ?? []}
                          dataKey="amount"
                          nameKey="method"
                          cx="50%"
                          cy="45%"
                          innerRadius={62}
                          outerRadius={92}
                          paddingAngle={4}
                        >
                          {(
                            dashboardSummary?.paymentBreakdown ?? []
                          ).map((entry, index) => {
                            const chartColors = [
                              "#2563eb",
                              "#8b5cf6",
                              "#10b981",
                              "#f59e0b",
                            ];

                            return (
                              <Cell
                                key={entry.method}
                                fill={chartColors[index % chartColors.length]}
                              />
                            );
                          })}
                        </Pie>

                        <Tooltip
                          formatter={(value) =>
                            formatCurrency(Number(value ?? 0))
                          }
                          labelFormatter={(value) => {
                            const labels: Record<string, string> = {
                              CASH: "Cash",
                              CARD: "Card",
                              BANK_TRANSFER: "Bank Transfer",
                              OTHER: "Other",
                            };

                            return labels[String(value)] ?? String(value);
                          }}
                          contentStyle={{
                            borderRadius: 10,
                            border: "1px solid #e5e7eb",
                            fontSize: 12,
                          }}
                        />

                        <Legend
                          verticalAlign="bottom"
                          height={36}
                          formatter={(value) => {
                            const labels: Record<string, string> = {
                              CASH: "Cash",
                              CARD: "Card",
                              BANK_TRANSFER: "Bank Transfer",
                              OTHER: "Other",
                            };

                            return labels[String(value)] ?? String(value);
                          }}
                        />
                      </PieChart>
                                       </ResponsiveContainer>

                    {/* Payment Method Amounts */}
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                        padding: "0 12px 12px",
                      }}
                    >
                      {(dashboardSummary?.paymentBreakdown ?? []).map(
                        (entry, index) => {
                          const labels: Record<string, string> = {
                            CASH: "Cash",
                            CARD: "Card",
                            BANK_TRANSFER: "Bank Transfer",
                            OTHER: "Other",
                          };

                          const colors = [
                            "#2563eb",
                            "#8b5cf6",
                            "#10b981",
                            "#f59e0b",
                          ];

                          return (
                            <div
                              key={entry.method}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "12px",
                                fontSize: "13px",
                              }}
                            >
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  color: "#64748b",
                                }}
                              >
                                <span
                                  style={{
                                    width: "9px",
                                    height: "9px",
                                    borderRadius: "50%",
                                    backgroundColor:
                                      colors[index % colors.length],
                                  }}
                                />
                                {labels[entry.method] ?? entry.method}
                              </span>

                              <strong style={{ color: "#1e293b" }}>
                                {formatCurrency(Number(entry.amount))}
                              </strong>
                            </div>
                          );
                        }
                      )}
                    </div>
                    </>
                  ) : (
                    <div className="chart-empty-state">
                      {dashboardLoading
                        ? "Loading payment data..."
                        : "No payment data available for the last 7 days."}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <section className="panel recent-panel">
              <div className="panel-heading recent-heading">
                <div>
                  <h4>Recent Repairs</h4>
                  <p>Latest repair records from your shop</p>
                </div>

                <div className="recent-actions">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search repairs..."
                    />
                  </div>

                  <button
                    className="primary-button"
                    onClick={() => requestModuleChange("Repair Management")}
                  >
                    <Plus size={15} />
                    New Repair
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>REPAIR ID</th>
                      <th>CUSTOMER</th>
                      <th>DEVICE</th>
                      <th>ISSUE</th>
                      <th>STATUS</th>
                      <th />
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRepairs.map((repair) => (
                      <tr key={repair.id}>
                        <td>
                          <span className="repair-id">{repair.id}</span>
                        </td>

                        <td>
                          <div className="customer-cell">
                            <span className={`customer-avatar ${
                              repair.status === "COMPLETED" ? "green" :
                              repair.status === "REPAIRING" ? "blue" :
                              repair.status === "WAITING FOR PARTS" ? "purple" : "orange"
                            }`}>
                              {repair.customerName.split(/\s+/).map((part) => part[0] ?? "").slice(0, 2).join("").toUpperCase()}
                            </span>
                            <strong>{repair.customerName}</strong>
                          </div>
                        </td>

                        <td>{repair.device}</td>
                        <td>{repair.issue}</td>

                        <td>
                          <span
                            className={`status-badge ${
                              repair.status === "WAITING FOR PARTS"
                                ? "waiting_for_parts"
                                : repair.status.toLowerCase()
                            }`}
                          >
                            <i />
                            {repair.status}
                          </span>
                        </td>


                        <td>
                          <button
                            className="row-more"
                            aria-label={`More options for ${repair.id}`}
                          >
                            <MoreHorizontal size={17} />
                          </button>
                        </td>
                      </tr>
                    ))}

                    {filteredRepairs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="empty-row">
                          {dashboardLoading && !dashboardSummary
                            ? "Loading recent repairs..."
                            : "No matching repair records found."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="table-footer">
                <span>Showing {filteredRepairs.length} records</span>
                <button
                  onClick={() => requestModuleChange("Repair Management")}
                >
                  View All Repairs <ChevronRight size={13} />
                </button>
              </div>
            </section>

            {dashboardError && (
              <div className="dashboard-note" role="alert">
                <AlertTriangle size={14} />
                {dashboardError}
              </div>
            )}
          </div>
        ) : (
          <div className="module-placeholder">
            <div className="placeholder-icon">
              <Settings size={28} />
            </div>

            <p className="eyebrow">ON MOBILE POS MODULE</p>
            <h3>{activeModule}</h3>
            <p>
              This module is part of the ON Mobile POS system. Its features
              will be implemented and connected to the local database in
              the upcoming development steps.
            </p>

            <button
              className="primary-button"
              onClick={() => requestModuleChange("Dashboard")}
            >
              <LayoutDashboard size={15} />
              Back to Dashboard
            </button>
          </div>
        )}
      </main>

      {isOwner && showOwnerAccountModal && (
        <div
          className="owner-account-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !ownerAccountSaving) {
              setShowOwnerAccountModal(false);
            }
          }}
        >
          <section
            className="owner-account-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-account-title"
          >
            <h2 id="owner-account-title">Owner Account Settings</h2>
            <p>
              Update the existing Owner username and password.
              Your shop records and employee accounts will remain unchanged.
            </p>

            <div className="owner-account-field">
              <label htmlFor="owner-account-username">Username</label>
              <input
                id="owner-account-username"
                type="text"
                autoComplete="username"
                value={ownerUsername}
                onChange={(event) => setOwnerUsername(event.target.value)}
                maxLength={30}
                disabled={ownerAccountSaving}
              />
            </div>

            <div className="owner-account-field">
              <label htmlFor="owner-account-password">New Password</label>
              <input
                id="owner-account-password"
                type="password"
                autoComplete="new-password"
                value={ownerPassword}
                onChange={(event) => setOwnerPassword(event.target.value)}
                minLength={10}
                maxLength={256}
                disabled={ownerAccountSaving}
                placeholder="Enter new password"
              />
            </div>

            <div className="owner-account-field">
              <label htmlFor="owner-account-confirm">Confirm New Password</label>
              <input
                id="owner-account-confirm"
                type="password"
                autoComplete="new-password"
                value={ownerConfirmPassword}
                onChange={(event) => setOwnerConfirmPassword(event.target.value)}
                minLength={10}
                maxLength={256}
                disabled={ownerAccountSaving}
                placeholder="Re-enter new password"
              />
            </div>

            {ownerAccountMessage && (
              <div
                className="owner-account-message"
                role={ownerAccountError ? "alert" : "status"}
                style={{
                  color: ownerAccountError ? "#dc2626" : "#15803d",
                }}
              >
                {ownerAccountMessage}
              </div>
            )}

            <div className="owner-account-actions">
              <button
                type="button"
                className="owner-account-cancel"
                onClick={() => setShowOwnerAccountModal(false)}
                disabled={ownerAccountSaving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="owner-account-save"
                onClick={() => void handleOwnerCredentialsUpdate()}
                disabled={ownerAccountSaving}
              >
                {ownerAccountSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}


export default function Home() {
  const [mode, setMode] = useState<AuthMode>("checking");
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function initializeApp() {
      try {
        const authApi = window.desktop?.auth;

        if (!authApi?.isSetupRequired || !authApi?.currentUser) {
          throw new Error("Authentication service is not available.");
        }

        const setupRequired = await authApi.isSetupRequired();

        if (cancelled) return;

        if (setupRequired) {
          setCurrentUser(null);
          setMode("setup");
          return;
        }

        const user = await authApi.currentUser();

        if (cancelled) return;

        if (user) {
          setCurrentUser(user);
          setMode("dashboard");
        } else {
          setCurrentUser(null);
          setMode("login");
        }
      } catch {
        if (!cancelled) {
          setCurrentUser(null);
          setMode("unavailable");
        }
      }
    }

    void initializeApp();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAuthSuccess() {
    try {
      const user = await window.desktop?.auth.currentUser();

      if (user) {
        setCurrentUser(user);
        setMode("dashboard");
      } else {
        setCurrentUser(null);
        setMode("login");
      }
    } catch {
      setMode("unavailable");
    }
  }

  async function handleLogout() {
    try {
      await window.desktop?.auth.logout();
      setCurrentUser(null);
      setMode("login");
    } catch {
      setMode("unavailable");
    }
  }

  if (mode === "dashboard" && currentUser) {
    return <Dashboard currentUser={currentUser} onLogout={handleLogout} onUserUpdated={setCurrentUser} />;
  }

  return (
    <AuthScreen
      mode={mode === "dashboard" ? "login" : mode}
      onSuccess={handleAuthSuccess}
    />
  );
}
















