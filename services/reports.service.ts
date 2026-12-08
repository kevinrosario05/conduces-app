import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { DashboardStats, DeliveryNoteWithSchool, GeneralReportTotals } from "@/types";
import { BUSINESS_TIMEZONE } from "@/lib/constants";
import { compareByDateThenDeliveryNumber, firstDayOfCurrentMonthInTimezone, todayIsoInTimezone } from "@/lib/utils";

type Client = SupabaseClient<Database>;

/** Agregados del Dashboard calculados en Postgres (RPC get_dashboard_stats, 0013).
 *  Una sola llamada, sin traer filas a la aplicación. Escala igual con 10 o 10.000 conduces. */
export async function getDashboardStats(supabase: Client): Promise<DashboardStats> {
  const today = todayIsoInTimezone(BUSINESS_TIMEZONE);
  const monthStart = firstDayOfCurrentMonthInTimezone(BUSINESS_TIMEZONE);

  const { data, error } = await supabase.rpc("get_dashboard_stats", {
    p_today: today,
    p_month_start: monthStart,
  });

  if (error) {
    console.error("getDashboardStats error", error.message);
    return { deliveriesToday: 0, rationsToday: 0, schoolsServedToday: 0, rationsThisMonth: 0 };
  }

  const raw = (data ?? {}) as Partial<Record<keyof DashboardStats, number>>;
  return {
    deliveriesToday: Number(raw.deliveriesToday ?? 0),
    rationsToday: Number(raw.rationsToday ?? 0),
    schoolsServedToday: Number(raw.schoolsServedToday ?? 0),
    rationsThisMonth: Number(raw.rationsThisMonth ?? 0),
  };
}

export interface GeneralReportParams {
  dateFrom: string;
  dateTo: string;
  schoolId?: string;
  status?: "active" | "cancelled" | "all";
}

export interface GeneralReportResult {
  rows: DeliveryNoteWithSchool[];
  totals: GeneralReportTotals;
}

/** Relación general de conduces: filas + totales, todo calculado desde la base de datos (DISTINCT real). */
export async function getGeneralReport(supabase: Client, params: GeneralReportParams): Promise<GeneralReportResult> {
  let query = supabase
    .from("delivery_notes")
    .select("*, schools ( id, code, name, active )")
    .gte("date", params.dateFrom)
    .lte("date", params.dateTo)
    .order("date", { ascending: true })
    .order("delivery_number", { ascending: true });

  if (params.schoolId) {
    query = query.eq("school_id", params.schoolId);
  }
  if (!params.status || params.status !== "all") {
    query = query.eq("status", params.status ?? "active");
  }

  const { data, error } = await query;

  if (error) {
    console.error("getGeneralReport error", error.message);
    return { rows: [], totals: { totalDeliveries: 0, uniqueSchools: 0, totalRations: 0 } };
  }

  const rows = ((data as unknown as DeliveryNoteWithSchool[]) ?? []).sort(compareByDateThenDeliveryNumber);
  const uniqueSchools = new Set(rows.map((row) => row.school_id)).size;
  const totalRations = rows.reduce((sum, row) => sum + row.ration_quantity, 0);

  return {
    rows,
    totals: {
      totalDeliveries: rows.length,
      uniqueSchools,
      totalRations,
    },
  };
}

export interface BySchoolReportParams {
  schoolId: string;
  dateFrom: string;
  dateTo: string;
}

export async function getReportBySchool(supabase: Client, params: BySchoolReportParams) {
  const { data, error } = await supabase
    .from("delivery_notes")
    .select("*, schools ( id, code, name, active )")
    .eq("school_id", params.schoolId)
    .eq("status", "active")
    .gte("date", params.dateFrom)
    .lte("date", params.dateTo)
    .order("date", { ascending: true });

  if (error) {
    console.error("getReportBySchool error", error.message);
    return { rows: [] as DeliveryNoteWithSchool[], totalDeliveries: 0, totalRations: 0 };
  }

  const rows = (data as unknown as DeliveryNoteWithSchool[]) ?? [];
  return {
    rows,
    totalDeliveries: rows.length,
    totalRations: rows.reduce((sum, row) => sum + row.ration_quantity, 0),
  };
}

export interface MonthlyReportRow {
  schoolId: string;
  code: string;
  name: string;
  deliveries: number;
  rations: number;
}

export interface MonthlyReportResult {
  totalDeliveries: number;
  totalRations: number;
  schoolsServed: number;
  dailyAverage: number;
  bySchool: MonthlyReportRow[];
}

export async function getMonthlyReport(supabase: Client, year: number, month: number): Promise<MonthlyReportResult> {
  const monthStr = String(month).padStart(2, "0");
  const dateFrom = `${year}-${monthStr}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const dateTo = `${year}-${monthStr}-${String(lastDay).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("delivery_notes")
    .select("ration_quantity, school_id, date, school_code_snapshot, school_name_snapshot")
    .eq("status", "active")
    .gte("date", dateFrom)
    .lte("date", dateTo);

  if (error) {
    console.error("getMonthlyReport error", error.message);
    return { totalDeliveries: 0, totalRations: 0, schoolsServed: 0, dailyAverage: 0, bySchool: [] };
  }

  const rows = data ?? [];
  const bySchoolMap = new Map<string, MonthlyReportRow>();
  const daysWithActivity = new Set<string>();

  for (const row of rows) {
    daysWithActivity.add(row.date);
    const existing = bySchoolMap.get(row.school_id);
    if (existing) {
      existing.deliveries += 1;
      existing.rations += row.ration_quantity ?? 0;
    } else {
      bySchoolMap.set(row.school_id, {
        schoolId: row.school_id,
        code: row.school_code_snapshot,
        name: row.school_name_snapshot,
        deliveries: 1,
        rations: row.ration_quantity ?? 0,
      });
    }
  }

  const totalRations = rows.reduce((sum, row) => sum + (row.ration_quantity ?? 0), 0);
  const bySchool = Array.from(bySchoolMap.values()).sort((a, b) => a.code.localeCompare(b.code));

  return {
    totalDeliveries: rows.length,
    totalRations,
    schoolsServed: bySchoolMap.size,
    dailyAverage: daysWithActivity.size > 0 ? Math.round(totalRations / daysWithActivity.size) : 0,
    bySchool,
  };
}

export interface RationsByDayRow {
  date: string;
  rations: number;
}

export async function getRationsByDay(supabase: Client, dateFrom: string, dateTo: string): Promise<RationsByDayRow[]> {
  const { data, error } = await supabase
    .from("delivery_notes")
    .select("date, ration_quantity")
    .eq("status", "active")
    .gte("date", dateFrom)
    .lte("date", dateTo);

  if (error) {
    console.error("getRationsByDay error", error.message);
    return [];
  }

  const map = new Map<string, number>();
  for (const row of data ?? []) {
    map.set(row.date, (map.get(row.date) ?? 0) + (row.ration_quantity ?? 0));
  }

  return Array.from(map.entries())
    .map(([date, rations]) => ({ date, rations }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
