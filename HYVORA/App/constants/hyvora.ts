// HYVORA — Real-Time Groundwater Intelligence & Decision Support
// Design tokens & API configuration.

export const API_BASE_URL = "http://10.225.187.217:8000/api/hyvora";

export const HyvoraTheme = {
  colors: {
    background: "#F8FAFC", // Soft slate-gray background for crisp card contrast
    surface: "#FFFFFF",
    surfaceElevated: "#FFFFFF",
    navy: "#0A2540",
    navyLight: "#1E3A5F",
    navySubtle: "#EBF3FC",
    accent: "#2563EB",
    accentHover: "#1D4ED8",
    accentSubtle: "#EFF6FF",
    border: "#E2E8F0",
    borderLight: "#F1F5F9",
    textPrimary: "#0F172A",
    textSecondary: "#64748B",
    textMuted: "#94A3B8",
    normal: "#059669",
    normalBg: "#ECFDF5",
    normalBorder: "#A7F3D0",
    watch: "#D97706",
    watchBg: "#FFFBEB",
    watchBorder: "#FDE68A",
    critical: "#DC2626",
    criticalBg: "#FEF2F2",
    criticalBorder: "#FECACA",
  },
  shadows: {
    sm: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    md: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      elevation: 4,
    },
    lg: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 8,
    },
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    full: 9999,
  },
  spacing: (n: number) => n * 4,
};

export const statusColor = (status: string) => {
  switch ((status || "").toUpperCase()) {
    case "NORMAL":
    case "GOOD":
      return HyvoraTheme.colors.normal;
    case "WATCH":
    case "MODERATE":
    case "MEDIUM":
      return HyvoraTheme.colors.watch;
    case "CRITICAL":
    case "POOR":
    case "HIGH":
      return HyvoraTheme.colors.critical;
    default:
      return HyvoraTheme.colors.textSecondary;
  }
};

export const statusBgColor = (status: string) => {
  switch ((status || "").toUpperCase()) {
    case "NORMAL":
    case "GOOD":
      return HyvoraTheme.colors.normalBg;
    case "WATCH":
    case "MODERATE":
    case "MEDIUM":
      return HyvoraTheme.colors.watchBg;
    case "CRITICAL":
    case "POOR":
    case "HIGH":
      return HyvoraTheme.colors.criticalBg;
    default:
      return HyvoraTheme.colors.navySubtle;
  }
};

export const statusBorderColor = (status: string) => {
  switch ((status || "").toUpperCase()) {
    case "NORMAL":
    case "GOOD":
      return HyvoraTheme.colors.normalBorder;
    case "WATCH":
    case "MODERATE":
    case "MEDIUM":
      return HyvoraTheme.colors.watchBorder;
    case "CRITICAL":
    case "POOR":
    case "HIGH":
      return HyvoraTheme.colors.criticalBorder;
    default:
      return HyvoraTheme.colors.border;
  }
};

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`);
  if (!res.ok) throw new Error(`HYVORA API error ${res.status}: ${path}`);
  return res.json();
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HYVORA API error ${res.status}: ${path}`);
  return res.json();
}

export function reportUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}
