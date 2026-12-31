export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_name: string;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string;
          household_id: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_name: string;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type: string;
          household_id: string;
          id?: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_name?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string;
          household_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_logs_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      household_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          household_id: string;
          id: string;
          invited_by: string | null;
          role: Database["public"]["Enums"]["household_role"];
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at: string;
          household_id: string;
          id?: string;
          invited_by?: string | null;
          role: Database["public"]["Enums"]["household_role"];
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          household_id?: string;
          id?: string;
          invited_by?: string | null;
          role?: Database["public"]["Enums"]["household_role"];
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_invitations_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "household_invitations_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "household_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      household_members: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          role: Database["public"]["Enums"]["household_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          role: Database["public"]["Enums"]["household_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          role?: Database["public"]["Enums"]["household_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "household_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      household_preferences: {
        Row: {
          created_at: string;
          household_id: string;
          measurement_system: string;
          soon_days: number;
          updated_at: string;
          urgent_days: number;
          week_starts_on: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          measurement_system: string;
          soon_days?: number;
          updated_at?: string;
          urgent_days?: number;
          week_starts_on: number;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          measurement_system?: string;
          soon_days?: number;
          updated_at?: string;
          urgent_days?: number;
          week_starts_on?: number;
        };
        Relationships: [
          {
            foreignKeyName: "household_preferences_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: true;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      households: {
        Row: {
          country_code: string;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          id: string;
          locale: string;
          name: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          currency_code: string;
          id?: string;
          locale: string;
          name: string;
          timezone: string;
          updated_at?: string;
        };
        Update: {
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          id?: string;
          locale?: string;
          name?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "households_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_batches: {
        Row: {
          brand: string | null;
          created_at: string;
          created_by: string | null;
          currency_code: string | null;
          date_type: Database["public"]["Enums"]["batch_date_type"];
          household_id: string;
          id: string;
          location_id: string;
          notes: string | null;
          price: number | null;
          product_id: string;
          purchased_on: string | null;
          quantity: number;
          unit: Database["public"]["Enums"]["measurement_unit"];
          updated_at: string;
          use_by_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          brand?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string | null;
          date_type: Database["public"]["Enums"]["batch_date_type"];
          household_id: string;
          id?: string;
          location_id: string;
          notes?: string | null;
          price?: number | null;
          product_id: string;
          purchased_on?: string | null;
          quantity: number;
          unit: Database["public"]["Enums"]["measurement_unit"];
          updated_at?: string;
          use_by_date?: string | null;
        };
        Update: {
          brand?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string | null;
          date_type?: Database["public"]["Enums"]["batch_date_type"];
          household_id?: string;
          id?: string;
          location_id?: string;
          notes?: string | null;
          price?: number | null;
          product_id?: string;
          purchased_on?: string | null;
          quantity?: number;
          unit?: Database["public"]["Enums"]["measurement_unit"];
          updated_at?: string;
          use_by_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_batches_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_batches_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_batches_location_fkey";
            columns: ["household_id", "location_id"];
            isOneToOne: false;
            referencedRelation: "storage_locations";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batches_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batches_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      inventory_movements: {
        Row: {
          actor_name: string;
          batch_id: string;
          created_at: string;
          created_by: string | null;
          from_location_id: string | null;
          household_id: string;
          id: string;
          kind: Database["public"]["Enums"]["inventory_movement_kind"];
          position: number;
          quantity_after: number;
          quantity_change: number;
          reason: string | null;
          request_id: string | null;
          to_location_id: string | null;
          undoes_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_name: string;
          batch_id: string;
          created_at?: string;
          created_by?: string | null;
          from_location_id?: string | null;
          household_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["inventory_movement_kind"];
          position: number;
          quantity_after: number;
          quantity_change: number;
          reason?: string | null;
          request_id?: string | null;
          to_location_id?: string | null;
          undoes_id?: string | null;
        };
        Update: {
          actor_name?: string;
          batch_id?: string;
          created_at?: string;
          created_by?: string | null;
          from_location_id?: string | null;
          household_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["inventory_movement_kind"];
          position?: number;
          quantity_after?: number;
          quantity_change?: number;
          reason?: string | null;
          request_id?: string | null;
          to_location_id?: string | null;
          undoes_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_movements_batch_fkey";
            columns: ["household_id", "batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_batches";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_batch_fkey";
            columns: ["household_id", "batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_items";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_from_location_fkey";
            columns: ["household_id", "from_location_id"];
            isOneToOne: false;
            referencedRelation: "storage_locations";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_to_location_fkey";
            columns: ["household_id", "to_location_id"];
            isOneToOne: false;
            referencedRelation: "storage_locations";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_undoes_fkey";
            columns: ["household_id", "undoes_id"];
            isOneToOne: true;
            referencedRelation: "inventory_movements";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      product_categories: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          key: string | null;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          key?: string | null;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          key?: string | null;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_categories_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          archived_at: string | null;
          category_id: string;
          created_at: string;
          created_by: string | null;
          default_unit: Database["public"]["Enums"]["measurement_unit"];
          household_id: string;
          id: string;
          low_stock_quantity: number | null;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          default_unit: Database["public"]["Enums"]["measurement_unit"];
          household_id: string;
          id?: string;
          low_stock_quantity?: number | null;
          name: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          default_unit?: Database["public"]["Enums"]["measurement_unit"];
          household_id?: string;
          id?: string;
          low_stock_quantity?: number | null;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_fkey";
            columns: ["household_id", "category_id"];
            isOneToOne: false;
            referencedRelation: "product_categories";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "products_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      storage_locations: {
        Row: {
          archived_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          key: string | null;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          key?: string | null;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          key?: string | null;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "storage_locations_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      inventory_items: {
        Row: {
          brand: string | null;
          category_id: string;
          category_name: string;
          created_at: string;
          currency_code: string | null;
          date_type: Database["public"]["Enums"]["batch_date_type"];
          days_left: number | null;
          freshness: Database["public"]["Enums"]["freshness"] | null;
          household_id: string;
          id: string;
          location_id: string;
          location_name: string;
          location_order: number;
          notes: string | null;
          price: number | null;
          product_id: string;
          product_name: string;
          purchased_on: string | null;
          quantity: number;
          search_text: string | null;
          unit: Database["public"]["Enums"]["measurement_unit"];
          use_by_date: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "inventory_batches_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_batches_location_fkey";
            columns: ["household_id", "location_id"];
            isOneToOne: false;
            referencedRelation: "storage_locations";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batches_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batches_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      product_stock: {
        Row: {
          batch_count: number;
          category_id: string;
          category_name: string;
          default_unit: Database["public"]["Enums"]["measurement_unit"];
          household_id: string;
          id: string;
          is_low: boolean;
          low_stock_quantity: number | null;
          name: string;
          quantity: number | null;
          search_text: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "products_category_fkey";
            columns: ["household_id", "category_id"];
            isOneToOne: false;
            referencedRelation: "product_categories";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "products_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      accept_household_invitation: { Args: { p_token: string }; Returns: string };
      add_inventory_batch: {
        Args: {
          p_brand?: string;
          p_category_id?: string;
          p_date_type?: Database["public"]["Enums"]["batch_date_type"];
          p_household_id: string;
          p_location_id: string;
          p_notes?: string;
          p_price?: number;
          p_product_name: string;
          p_purchased_on?: string;
          p_quantity: number;
          p_request_id: string;
          p_unit: Database["public"]["Enums"]["measurement_unit"];
          p_use_by_date?: string;
        };
        Returns: string;
      };
      adjust_inventory_batch: {
        Args: {
          p_batch_id: string;
          p_quantity: number;
          p_request_id: string;
          p_unit: Database["public"]["Enums"]["measurement_unit"];
        };
        Returns: string;
      };
      change_household_member_role: {
        Args: { p_member_id: string; p_role: Database["public"]["Enums"]["household_role"] };
        Returns: undefined;
      };
      consume_inventory_batch: {
        Args: {
          p_batch_id: string;
          p_quantity: number;
          p_request_id: string;
          p_unit: Database["public"]["Enums"]["measurement_unit"];
        };
        Returns: string;
      };
      create_household: {
        Args: {
          p_country_code: string;
          p_currency_code: string;
          p_locale: string;
          p_measurement_system: string;
          p_name: string;
          p_timezone: string;
          p_week_starts_on: number;
        };
        Returns: string;
      };
      create_household_invitation: {
        Args: {
          p_email: string;
          p_household_id: string;
          p_role: Database["public"]["Enums"]["household_role"];
        };
        Returns: {
          expires_at: string;
          invitation_id: string;
          token: string;
        }[];
      };
      discard_inventory_batch: {
        Args: {
          p_batch_id: string;
          p_quantity: number;
          p_reason: string;
          p_request_id: string;
          p_unit: Database["public"]["Enums"]["measurement_unit"];
        };
        Returns: string;
      };
      preview_household_invitation: {
        Args: { p_token: string };
        Returns: {
          email_matches: boolean;
          household_name: string;
          inviter_name: string;
          role: Database["public"]["Enums"]["household_role"];
          status: string;
        }[];
      };
      remove_household_member: { Args: { p_member_id: string }; Returns: undefined };
      remove_inventory_batch: { Args: { p_batch_id: string; p_request_id: string }; Returns: string };
      remove_product: { Args: { p_product_id: string }; Returns: undefined };
      remove_product_category: { Args: { p_category_id: string }; Returns: undefined };
      remove_storage_location: { Args: { p_location_id: string }; Returns: undefined };
      revoke_household_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      transfer_inventory_batch: {
        Args: {
          p_batch_id: string;
          p_location_id: string;
          p_quantity: number;
          p_request_id: string;
          p_unit: Database["public"]["Enums"]["measurement_unit"];
        };
        Returns: string;
      };
      undo_inventory_movement: { Args: { p_movement_id: string; p_request_id: string }; Returns: string };
      update_household_settings: {
        Args: {
          p_country_code: string;
          p_currency_code: string;
          p_household_id: string;
          p_locale: string;
          p_measurement_system: string;
          p_name: string;
          p_timezone: string;
          p_week_starts_on: number;
        };
        Returns: undefined;
      };
      update_inventory_batch: {
        Args: {
          p_batch_id: string;
          p_brand?: string;
          p_date_type: Database["public"]["Enums"]["batch_date_type"];
          p_notes?: string;
          p_price?: number;
          p_purchased_on?: string;
          p_use_by_date?: string;
        };
        Returns: undefined;
      };
      update_product: {
        Args: {
          p_category_id: string;
          p_default_unit: Database["public"]["Enums"]["measurement_unit"];
          p_low_stock_quantity?: number;
          p_name: string;
          p_product_id: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      batch_date_type: "expiry" | "best_before" | "none";
      freshness: "expired" | "past_best_before" | "today" | "urgent" | "soon" | "fresh" | "undated";
      household_role: "viewer" | "member" | "administrator" | "owner";
      inventory_movement_kind: "added" | "consumed" | "discarded" | "adjusted" | "transferred";
      measurement_unit: "g" | "kg" | "oz" | "lb" | "ml" | "l" | "fl_oz" | "item";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      batch_date_type: ["expiry", "best_before", "none"],
      freshness: ["expired", "past_best_before", "today", "urgent", "soon", "fresh", "undated"],
      household_role: ["viewer", "member", "administrator", "owner"],
      inventory_movement_kind: ["added", "consumed", "discarded", "adjusted", "transferred"],
      measurement_unit: ["g", "kg", "oz", "lb", "ml", "l", "fl_oz", "item"],
    },
  },
} as const;
