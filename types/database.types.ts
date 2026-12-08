/**
 * Tipos que reflejan el esquema SQL en /supabase/migrations.
 *
 * Escritos a mano porque este proyecto no tuvo, durante su generación inicial,
 * una conexión activa a un proyecto Supabase real desde la cual ejecutar
 * `supabase gen types typescript`. En cuanto tengas tu proyecto creado y
 * enlazado, se recomienda regenerar este archivo con:
 *
 *   npx supabase gen types typescript --project-id TU_PROJECT_ID > types/database.types.ts
 *
 * y luego adaptar los tipos de dominio en `types/index.ts` si algo cambió.
 *
 * NOTA DE COMPATIBILIDAD: se omite deliberadamente `__InternalSupabase`.
 * La versión de @supabase/ssr usada por este proyecto y versiones recientes
 * de @supabase/supabase-js pueden inferir parámetros genéricos distintos cuando
 * ese metadato está presente. Eso hace que el cliente devuelto por
 * `createServerClient<Database>()` deje de ser asignable a
 * `SupabaseClient<Database>` y provoca decenas de errores en cascada en todas
 * las Server Actions/Services. Sin ese metadato, ambas APIs usan el mismo
 * esquema `public` y la inferencia de Tables/Functions permanece intacta.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          email: string | null;
          role: "admin" | "digitador" | "consulta";
          active: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          email?: string | null;
          role?: "admin" | "digitador" | "consulta";
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          email?: string | null;
          role?: "admin" | "digitador" | "consulta";
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      schools: {
        Row: {
          id: string;
          code: string;
          name: string;
          director: string | null;
          phone: string | null;
          address: string | null;
          province: string | null;
          municipality: string | null;
          regional_district: string | null;
          default_rations: number | null;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          director?: string | null;
          phone?: string | null;
          address?: string | null;
          province?: string | null;
          municipality?: string | null;
          regional_district?: string | null;
          default_rations?: number | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          director?: string | null;
          phone?: string | null;
          address?: string | null;
          province?: string | null;
          municipality?: string | null;
          regional_district?: string | null;
          default_rations?: number | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
          created_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "schools_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      menus: {
        Row: {
          id: string;
          name: string;
          description: string;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description: string;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      delivery_notes: {
        Row: {
          id: string;
          delivery_number: string;
          date: string;
          school_id: string;
          ration_quantity: number;
          service_type: string;
          menu_id: string | null;
          product_description: string | null;
          observations: string | null;
          status: "active" | "cancelled";
          school_code_snapshot: string;
          school_name_snapshot: string;
          director_snapshot: string | null;
          phone_snapshot: string | null;
          address_snapshot: string | null;
          municipality_snapshot: string | null;
          regional_district_snapshot: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          cancelled_at: string | null;
          cancelled_by: string | null;
          cancel_reason: string | null;
        };
        Insert: {
          id?: string;
          delivery_number: string;
          date: string;
          school_id: string;
          ration_quantity: number;
          service_type?: string;
          menu_id?: string | null;
          product_description?: string | null;
          observations?: string | null;
          status?: "active" | "cancelled";
          school_code_snapshot?: string;
          school_name_snapshot?: string;
          director_snapshot?: string | null;
          phone_snapshot?: string | null;
          address_snapshot?: string | null;
          municipality_snapshot?: string | null;
          regional_district_snapshot?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancel_reason?: string | null;
        };
        Update: {
          id?: string;
          delivery_number?: string;
          date?: string;
          school_id?: string;
          ration_quantity?: number;
          service_type?: string;
          menu_id?: string | null;
          product_description?: string | null;
          observations?: string | null;
          status?: "active" | "cancelled";
          school_code_snapshot?: string;
          school_name_snapshot?: string;
          director_snapshot?: string | null;
          phone_snapshot?: string | null;
          address_snapshot?: string | null;
          municipality_snapshot?: string | null;
          regional_district_snapshot?: string | null;
          updated_by?: string | null;
          updated_at?: string;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          cancel_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_notes_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_notes_menu_id_fkey";
            columns: ["menu_id"];
            isOneToOne: false;
            referencedRelation: "menus";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_notes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_notes_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_notes_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      company_settings: {
        Row: {
          id: number;
          company_name: string;
          rnc: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          logo_url: string | null;
          date_format: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          company_name: string;
          rnc?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          logo_url?: string | null;
          date_format?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          company_name?: string;
          rnc?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          logo_url?: string | null;
          date_format?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_closings: {
        Row: {
          id: string;
          year: number;
          month: number;
          status: "open" | "closed";
          closed_at: string | null;
          closed_by: string | null;
          reopened_at: string | null;
          reopened_by: string | null;
          reopen_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          year: number;
          month: number;
          status?: "open" | "closed";
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          year?: number;
          month?: number;
          status?: "open" | "closed";
          closed_at?: string | null;
          closed_by?: string | null;
          reopened_at?: string | null;
          reopened_by?: string | null;
          reopen_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_closings_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "monthly_closings_reopened_by_fkey";
            columns: ["reopened_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      delete_delivery_note: {
        Args: { p_id: string; p_delivery_number: string; p_date: string; p_reason?: string | null };
        Returns: boolean;
      };
      get_dashboard_stats: {
        Args: { p_today: string; p_month_start: string };
        Returns: Json;
      };
      next_delivery_number: {
        Args: Record<string, never>;
        Returns: string;
      };
      next_delivery_number_preview: {
        Args: Record<string, never>;
        Returns: string;
      };
      admin_set_next_delivery_number: {
        Args: { new_start: number };
        Returns: void;
      };
      create_delivery_notes_batch: {
        Args: { payload: Json };
        Returns: Json;
      };
      current_role_name: {
        Args: Record<string, never>;
        Returns: string;
      };
      get_monthly_closings_overview: {
        Args: Record<string, never>;
        Returns: {
          year: number;
          month: number;
          total_conduces: number;
          total_raciones: number;
          schools_served: number;
          days_with_deliveries: number;
        }[];
      };
      close_month: {
        Args: { p_year: number; p_month: number };
        Returns: Json;
      };
      reopen_month: {
        Args: { p_year: number; p_month: number; p_reason: string };
        Returns: Json;
      };
      get_profile_names: {
        Args: { p_ids: string[] };
        Returns: { id: string; full_name: string | null }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
