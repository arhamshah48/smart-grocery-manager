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
      bill_split_people: {
        Row: {
          household_id: string;
          id: string;
          position: number;
          split_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          id?: string;
          position: number;
          split_id: string;
          user_id?: string | null;
        };
        Update: {
          household_id?: string;
          id?: string;
          position?: number;
          split_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "bill_split_people_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bill_split_people_split_fkey";
            columns: ["household_id", "split_id"];
            isOneToOne: false;
            referencedRelation: "bill_splits";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "bill_split_people_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bill_splits: {
        Row: {
          billed_on: string;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          household_id: string;
          id: string;
          request_id: string;
          store_name: string | null;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          billed_on: string;
          created_at?: string;
          created_by?: string | null;
          currency_code: string;
          household_id: string;
          id?: string;
          request_id: string;
          store_name?: string | null;
          total: number;
        };
        Update: {
          billed_on?: string;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          household_id?: string;
          id?: string;
          request_id?: string;
          store_name?: string | null;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "bill_splits_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bill_splits_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      budgets: {
        Row: {
          amount: number | null;
          created_at: string;
          created_by: string | null;
          currency_code: string;
          household_id: string;
          id: string;
          starts_on: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency_code: string;
          household_id: string;
          id?: string;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          amount?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          household_id?: string;
          id?: string;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "budgets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budgets_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      favourite_recipes: {
        Row: {
          created_at: string;
          household_id: string;
          recipe_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          recipe_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          recipe_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favourite_recipes_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favourite_recipes_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      food_rules: {
        Row: {
          allergies: string[];
          avoided: string[];
          cuisines: string[];
          diets: string[];
          disliked: string[];
          household_id: string;
          notes: string | null;
          staples: string[];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allergies?: string[];
          avoided?: string[];
          cuisines?: string[];
          diets?: string[];
          disliked?: string[];
          household_id: string;
          notes?: string | null;
          staples?: string[];
          updated_at?: string;
        };
        Update: {
          allergies?: string[];
          avoided?: string[];
          cuisines?: string[];
          diets?: string[];
          disliked?: string[];
          household_id?: string;
          notes?: string | null;
          staples?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "food_rules_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: true;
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
          money_min_role: Database["public"]["Enums"]["household_role"];
          price_city: string | null;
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
          money_min_role?: Database["public"]["Enums"]["household_role"];
          price_city?: string | null;
          soon_days?: number;
          updated_at?: string;
          urgent_days?: number;
          week_starts_on: number;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          measurement_system?: string;
          money_min_role?: Database["public"]["Enums"]["household_role"];
          price_city?: string | null;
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
      inventory_batch_prices: {
        Row: {
          batch_id: string;
          created_at: string;
          currency_code: string;
          household_id: string;
          price: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          created_at?: string;
          currency_code: string;
          household_id: string;
          price: number;
          updated_at?: string;
        };
        Update: {
          batch_id?: string;
          created_at?: string;
          currency_code?: string;
          household_id?: string;
          price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_batch_prices_batch_fkey";
            columns: ["household_id", "batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_batches";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batch_prices_batch_fkey";
            columns: ["household_id", "batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_items";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "inventory_batch_prices_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_batches: {
        Row: {
          brand: string | null;
          created_at: string;
          created_by: string | null;
          date_type: Database["public"]["Enums"]["batch_date_type"];
          household_id: string;
          id: string;
          location_id: string;
          notes: string | null;
          product_id: string;
          purchase_item_id: string | null;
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
          date_type: Database["public"]["Enums"]["batch_date_type"];
          household_id: string;
          id?: string;
          location_id: string;
          notes?: string | null;
          product_id: string;
          purchase_item_id?: string | null;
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
          date_type?: Database["public"]["Enums"]["batch_date_type"];
          household_id?: string;
          id?: string;
          location_id?: string;
          notes?: string | null;
          product_id?: string;
          purchase_item_id?: string | null;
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
          {
            foreignKeyName: "inventory_batches_purchase_item_fkey";
            columns: ["household_id", "purchase_item_id"];
            isOneToOne: true;
            referencedRelation: "purchase_items";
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
      meal_plans: {
        Row: {
          cooked_at: string | null;
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          meal_type: Database["public"]["Enums"]["meal_type"];
          planned_on: string;
          recipe_id: string | null;
          servings: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cooked_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id: string;
          id: string;
          meal_type: Database["public"]["Enums"]["meal_type"];
          planned_on: string;
          recipe_id?: string | null;
          servings: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          cooked_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          meal_type?: Database["public"]["Enums"]["meal_type"];
          planned_on?: string;
          recipe_id?: string | null;
          servings?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_plans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_plans_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_plans_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      meal_uses: {
        Row: {
          household_id: string;
          meal_id: string;
          movement_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          meal_id: string;
          movement_id: string;
        };
        Update: {
          household_id?: string;
          meal_id?: string;
          movement_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_uses_meal_fkey";
            columns: ["household_id", "meal_id"];
            isOneToOne: false;
            referencedRelation: "meal_plans";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "meal_uses_movement_fkey";
            columns: ["household_id", "movement_id"];
            isOneToOne: true;
            referencedRelation: "inventory_movements";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      notification_reads: {
        Row: {
          household_id: string;
          key: string;
          read_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          key: string;
          read_at?: string;
          user_id: string;
        };
        Update: {
          household_id?: string;
          key?: string;
          read_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_reads_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_reads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      price_alerts: {
        Row: {
          attempted_at: string | null;
          checked_at: string | null;
          city: string | null;
          created_at: string;
          created_by: string | null;
          currency_code: string | null;
          dropped_from: number | null;
          dropped_on: string | null;
          household_id: string;
          id: string;
          is_pack_estimate: boolean;
          name: string;
          pack_quantity: number | null;
          pack_unit: Database["public"]["Enums"]["measurement_unit"] | null;
          price: number | null;
          product: string | null;
          reference: number | null;
          store: string | null;
          value: number | null;
          value_unit: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string | null;
          checked_at?: string | null;
          city?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string | null;
          dropped_from?: number | null;
          dropped_on?: string | null;
          household_id: string;
          id?: string;
          is_pack_estimate?: boolean;
          name: string;
          pack_quantity?: number | null;
          pack_unit?: Database["public"]["Enums"]["measurement_unit"] | null;
          price?: number | null;
          product?: string | null;
          reference?: number | null;
          store?: string | null;
          value?: number | null;
          value_unit?: string | null;
        };
        Update: {
          attempted_at?: string | null;
          checked_at?: string | null;
          city?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency_code?: string | null;
          dropped_from?: number | null;
          dropped_on?: string | null;
          household_id?: string;
          id?: string;
          is_pack_estimate?: boolean;
          name?: string;
          pack_quantity?: number | null;
          pack_unit?: Database["public"]["Enums"]["measurement_unit"] | null;
          price?: number | null;
          product?: string | null;
          reference?: number | null;
          store?: string | null;
          value?: number | null;
          value_unit?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "price_alerts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "price_alerts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      product_barcodes: {
        Row: {
          barcode: string;
          brand: string | null;
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          pack_quantity: number;
          pack_unit: Database["public"]["Enums"]["measurement_unit"];
          product_id: string;
          source: Database["public"]["Enums"]["barcode_source"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          barcode: string;
          brand?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id: string;
          id?: string;
          pack_quantity: number;
          pack_unit: Database["public"]["Enums"]["measurement_unit"];
          product_id: string;
          source: Database["public"]["Enums"]["barcode_source"];
          updated_at?: string;
        };
        Update: {
          barcode?: string;
          brand?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          pack_quantity?: number;
          pack_unit?: Database["public"]["Enums"]["measurement_unit"];
          product_id?: string;
          source?: Database["public"]["Enums"]["barcode_source"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_barcodes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_barcodes_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_barcodes_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "product_barcodes_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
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
      purchase_items: {
        Row: {
          category_id: string | null;
          created_at: string;
          description: string;
          household_id: string;
          id: string;
          line_total: number | null;
          position: number;
          product_id: string | null;
          purchase_id: string;
          quantity: number | null;
          unit: Database["public"]["Enums"]["measurement_unit"] | null;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          description: string;
          household_id: string;
          id?: string;
          line_total?: number | null;
          position: number;
          product_id?: string | null;
          purchase_id: string;
          quantity?: number | null;
          unit?: Database["public"]["Enums"]["measurement_unit"] | null;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          description?: string;
          household_id?: string;
          id?: string;
          line_total?: number | null;
          position?: number;
          product_id?: string | null;
          purchase_id?: string;
          quantity?: number | null;
          unit?: Database["public"]["Enums"]["measurement_unit"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_items_category_fkey";
            columns: ["household_id", "category_id"];
            isOneToOne: false;
            referencedRelation: "product_categories";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "purchase_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "purchase_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "purchase_items_purchase_fkey";
            columns: ["household_id", "purchase_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["household_id", "purchase_id"];
          },
          {
            foreignKeyName: "purchase_items_purchase_fkey";
            columns: ["household_id", "purchase_id"];
            isOneToOne: false;
            referencedRelation: "purchases";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      purchases: {
        Row: {
          created_at: string;
          created_by: string | null;
          currency_code: string;
          discount_total: number;
          household_id: string;
          id: string;
          payment_method: Database["public"]["Enums"]["payment_method"] | null;
          purchased_on: string;
          request_id: string | null;
          source: Database["public"]["Enums"]["purchase_source"];
          store_name: string | null;
          tax_total: number;
          taxes: NonNullable<Json>;
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          currency_code: string;
          discount_total?: number;
          household_id: string;
          id?: string;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          purchased_on: string;
          request_id?: string | null;
          source: Database["public"]["Enums"]["purchase_source"];
          store_name?: string | null;
          tax_total?: never;
          taxes?: NonNullable<Json>;
          total: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          currency_code?: string;
          discount_total?: number;
          household_id?: string;
          id?: string;
          payment_method?: Database["public"]["Enums"]["payment_method"] | null;
          purchased_on?: string;
          request_id?: string | null;
          source?: Database["public"]["Enums"]["purchase_source"];
          store_name?: string | null;
          tax_total?: never;
          taxes?: NonNullable<Json>;
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchases_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchases_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      receipt_items: {
        Row: {
          created_at: string;
          decision: Database["public"]["Enums"]["receipt_item_decision"];
          household_id: string;
          id: string;
          is_charge: boolean;
          is_uncertain: boolean;
          line_total: number | null;
          name: string;
          position: number;
          product_id: string | null;
          quantity: number;
          raw_text: string;
          receipt_id: string;
          unit: Database["public"]["Enums"]["measurement_unit"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decision?: Database["public"]["Enums"]["receipt_item_decision"];
          household_id: string;
          id?: string;
          is_charge: boolean;
          is_uncertain: boolean;
          line_total?: number | null;
          name: string;
          position: number;
          product_id?: string | null;
          quantity: number;
          raw_text: string;
          receipt_id: string;
          unit: Database["public"]["Enums"]["measurement_unit"];
        };
        Update: {
          created_at?: string;
          decision?: Database["public"]["Enums"]["receipt_item_decision"];
          household_id?: string;
          id?: string;
          is_charge?: boolean;
          is_uncertain?: boolean;
          line_total?: number | null;
          name?: string;
          position?: number;
          product_id?: string | null;
          quantity?: number;
          raw_text?: string;
          receipt_id?: string;
          unit?: Database["public"]["Enums"]["measurement_unit"];
        };
        Relationships: [
          {
            foreignKeyName: "receipt_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "receipt_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "receipt_items_receipt_fkey";
            columns: ["household_id", "receipt_id"];
            isOneToOne: false;
            referencedRelation: "receipts";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      receipts: {
        Row: {
          content_hash: string;
          created_at: string;
          discount_total: number | null;
          failure_reason: string | null;
          file_path: string | null;
          file_size: number;
          file_type: string;
          household_id: string;
          id: string;
          purchase_id: string | null;
          purchased_on: string | null;
          reading_id: string | null;
          reading_started_at: string | null;
          status: Database["public"]["Enums"]["receipt_status"];
          store_name: string | null;
          taxes: NonNullable<Json>;
          total: number | null;
          updated_at: string;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          content_hash: string;
          created_at?: string;
          discount_total?: number | null;
          failure_reason?: string | null;
          file_path?: never;
          file_size: number;
          file_type: string;
          household_id: string;
          id?: string;
          purchase_id?: string | null;
          purchased_on?: string | null;
          reading_id?: string | null;
          reading_started_at?: string | null;
          status?: Database["public"]["Enums"]["receipt_status"];
          store_name?: string | null;
          taxes?: NonNullable<Json>;
          total?: number | null;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          content_hash?: string;
          created_at?: string;
          discount_total?: number | null;
          failure_reason?: string | null;
          file_path?: never;
          file_size?: number;
          file_type?: string;
          household_id?: string;
          id?: string;
          purchase_id?: string | null;
          purchased_on?: string | null;
          reading_id?: string | null;
          reading_started_at?: string | null;
          status?: Database["public"]["Enums"]["receipt_status"];
          store_name?: string | null;
          taxes?: NonNullable<Json>;
          total?: number | null;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "receipts_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_purchase_fkey";
            columns: ["household_id", "purchase_id"];
            isOneToOne: true;
            referencedRelation: "expenses";
            referencedColumns: ["household_id", "purchase_id"];
          },
          {
            foreignKeyName: "receipts_purchase_fkey";
            columns: ["household_id", "purchase_id"];
            isOneToOne: true;
            referencedRelation: "purchases";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "receipts_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recipe_ingredients: {
        Row: {
          is_optional: boolean;
          name: string;
          other_quantity: number | null;
          other_unit: Database["public"]["Enums"]["recipe_unit"] | null;
          position: number;
          preparation: string | null;
          quantity: number | null;
          recipe_id: string;
          unit: Database["public"]["Enums"]["recipe_unit"] | null;
        };
        ComputedFields: never;
        Insert: {
          is_optional?: boolean;
          name: string;
          other_quantity?: number | null;
          other_unit?: Database["public"]["Enums"]["recipe_unit"] | null;
          position: number;
          preparation?: string | null;
          quantity?: number | null;
          recipe_id: string;
          unit?: Database["public"]["Enums"]["recipe_unit"] | null;
        };
        Update: {
          is_optional?: boolean;
          name?: string;
          other_quantity?: number | null;
          other_unit?: Database["public"]["Enums"]["recipe_unit"] | null;
          position?: number;
          preparation?: string | null;
          quantity?: number | null;
          recipe_id?: string;
          unit?: Database["public"]["Enums"]["recipe_unit"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      recipes: {
        Row: {
          cook_minutes: number;
          created_at: string;
          created_by: string | null;
          cuisine: string;
          difficulty: Database["public"]["Enums"]["recipe_difficulty"];
          household_id: string | null;
          id: string;
          meal_types: Database["public"]["Enums"]["meal_type"][];
          prep_minutes: number;
          servings: number;
          source: Database["public"]["Enums"]["recipe_source"];
          steps: string[];
          summary: string;
          title: string;
          vessel: string;
        };
        ComputedFields: never;
        Insert: {
          cook_minutes: number;
          created_at?: string;
          created_by?: string | null;
          cuisine: string;
          difficulty: Database["public"]["Enums"]["recipe_difficulty"];
          household_id?: string | null;
          id?: string;
          meal_types: Database["public"]["Enums"]["meal_type"][];
          prep_minutes: number;
          servings: number;
          source: Database["public"]["Enums"]["recipe_source"];
          steps: string[];
          summary: string;
          title: string;
          vessel?: string;
        };
        Update: {
          cook_minutes?: number;
          created_at?: string;
          created_by?: string | null;
          cuisine?: string;
          difficulty?: Database["public"]["Enums"]["recipe_difficulty"];
          household_id?: string | null;
          id?: string;
          meal_types?: Database["public"]["Enums"]["meal_type"][];
          prep_minutes?: number;
          servings?: number;
          source?: Database["public"]["Enums"]["recipe_source"];
          steps?: string[];
          summary?: string;
          title?: string;
          vessel?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recipes_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      shopping_items: {
        Row: {
          category_id: string | null;
          created_at: string;
          created_by: string | null;
          finished_at: string | null;
          household_id: string;
          id: string;
          list_id: string;
          name: string;
          note: string | null;
          product_id: string | null;
          purchased_at: string | null;
          purchased_by: string | null;
          quantity: number | null;
          trip_id: string | null;
          unit: Database["public"]["Enums"]["measurement_unit"] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          finished_at?: string | null;
          household_id: string;
          id?: string;
          list_id: string;
          name: string;
          note?: string | null;
          product_id?: string | null;
          purchased_at?: string | null;
          purchased_by?: string | null;
          quantity?: number | null;
          trip_id?: string | null;
          unit?: Database["public"]["Enums"]["measurement_unit"] | null;
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          finished_at?: string | null;
          household_id?: string;
          id?: string;
          list_id?: string;
          name?: string;
          note?: string | null;
          product_id?: string | null;
          purchased_at?: string | null;
          purchased_by?: string | null;
          quantity?: number | null;
          trip_id?: string | null;
          unit?: Database["public"]["Enums"]["measurement_unit"] | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shopping_items_category_fkey";
            columns: ["household_id", "category_id"];
            isOneToOne: false;
            referencedRelation: "product_categories";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_items_list_fkey";
            columns: ["household_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "open_shopping_lists";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_list_fkey";
            columns: ["household_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "shopping_lists";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_purchased_by_fkey";
            columns: ["purchased_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      shopping_lists: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shopping_lists_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_lists_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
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
      bought_before: {
        Row: {
          household_id: string;
          last_bought_at: string | null;
          name: string;
          quantity: number | null;
          times_bought: number;
          trip_id: string | null;
          unit: Database["public"]["Enums"]["measurement_unit"] | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "shopping_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount: number | null;
          category_id: string | null;
          currency_code: string;
          household_id: string;
          kind: Database["public"]["Enums"]["expense_kind"] | null;
          month: string | null;
          purchase_id: string;
          spent_on: string;
          store_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "purchases_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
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
      monthly_category_spending: {
        Row: {
          amount: number | null;
          category_id: string | null;
          category_name: string | null;
          currency_code: string;
          household_id: string;
          kind: Database["public"]["Enums"]["expense_kind"] | null;
          month: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "purchases_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_spending: {
        Row: {
          amount: number | null;
          currency_code: string;
          household_id: string;
          month: string | null;
          purchase_count: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "purchases_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_store_spending: {
        Row: {
          amount: number | null;
          currency_code: string;
          household_id: string;
          month: string | null;
          purchase_count: number;
          store_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "purchases_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      open_shopping_items: {
        Row: {
          category_id: string;
          category_name: string;
          category_order: number;
          created_at: string;
          household_id: string;
          id: string;
          list_id: string;
          name: string;
          note: string | null;
          product_id: string | null;
          purchased_at: string | null;
          purchased_by_name: string | null;
          quantity: number | null;
          unit: Database["public"]["Enums"]["measurement_unit"] | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "shopping_items_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shopping_items_list_fkey";
            columns: ["household_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "open_shopping_lists";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_list_fkey";
            columns: ["household_id", "list_id"];
            isOneToOne: false;
            referencedRelation: "shopping_lists";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "product_stock";
            referencedColumns: ["household_id", "id"];
          },
          {
            foreignKeyName: "shopping_items_product_fkey";
            columns: ["household_id", "product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["household_id", "id"];
          },
        ];
      };
      open_shopping_lists: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          in_basket_count: number;
          name: string;
          to_buy_count: number;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "shopping_lists_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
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
      watched_prices: {
        Row: {
          attempted_at: string | null;
          checked_at: string | null;
          city: string | null;
          created_at: string;
          created_by: string | null;
          currency_code: string | null;
          dropped_from: number | null;
          dropped_on: string | null;
          household_id: string;
          id: string;
          is_due: boolean | null;
          is_pack_estimate: boolean;
          name: string;
          pack_quantity: number | null;
          pack_unit: Database["public"]["Enums"]["measurement_unit"] | null;
          price: number | null;
          product: string | null;
          reference: number | null;
          store: string | null;
          value: number | null;
          value_unit: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "price_alerts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "price_alerts_household_id_fkey";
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
          p_barcode?: string;
          p_barcode_source?: Database["public"]["Enums"]["barcode_source"];
          p_brand?: string;
          p_category_id?: string;
          p_date_type?: Database["public"]["Enums"]["batch_date_type"];
          p_household_id: string;
          p_location_id: string;
          p_notes?: string;
          p_pack_quantity?: number;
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
      add_meals: { Args: { p_household_id: string; p_meals: Json }; Returns: number };
      add_price_alert: { Args: { p_household_id: string; p_name: string }; Returns: string };
      add_receipt: {
        Args: { p_content_hash: string; p_file_size: number; p_file_type: string; p_household_id: string };
        Returns: {
          content_hash: string;
          created_at: string;
          discount_total: number | null;
          failure_reason: string | null;
          file_path: string | null;
          file_size: number;
          file_type: string;
          household_id: string;
          id: string;
          purchase_id: string | null;
          purchased_on: string | null;
          reading_id: string | null;
          reading_started_at: string | null;
          status: Database["public"]["Enums"]["receipt_status"];
          store_name: string | null;
          taxes: NonNullable<Json>;
          total: number | null;
          updated_at: string;
          uploaded_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "receipts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_shopping_items: { Args: { p_items: Json; p_list_id: string }; Returns: number };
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
      check_my_password: { Args: { p_password: string }; Returns: boolean };
      choose_kitchen: {
        Args: { p_household_id: string; p_kitchen: string; p_staples?: string[] };
        Returns: undefined;
      };
      confirm_receipt: {
        Args: {
          p_allow_duplicate?: boolean;
          p_discount_total?: number;
          p_items: Json;
          p_payment_method?: Database["public"]["Enums"]["payment_method"];
          p_purchased_on: string;
          p_receipt_id: string;
          p_store_name?: string;
          p_taxes?: Json;
          p_total: number;
        };
        Returns: string;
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
      cook_meal: { Args: { p_meal_id: string; p_uses: Json }; Returns: undefined };
      count_bill_reading: { Args: { p_household_id: string }; Returns: undefined };
      count_price_lookup: { Args: { p_household_id: string }; Returns: undefined };
      count_question: { Args: { p_household_id: string }; Returns: undefined };
      create_bill_split: {
        Args: {
          p_billed_on: string;
          p_household_id: string;
          p_people: string[];
          p_request_id: string;
          p_store_name?: string;
          p_total: number;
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
      create_shopping_list: { Args: { p_household_id: string; p_name: string }; Returns: string };
      delete_bill_split: { Args: { p_split_id: string }; Returns: undefined };
      delete_my_account: { Args: { p_password: string }; Returns: boolean };
      delete_purchase: { Args: { p_purchase_id: string }; Returns: undefined };
      delete_receipt: { Args: { p_receipt_id: string }; Returns: undefined };
      delete_recipe: { Args: { p_recipe_id: string }; Returns: undefined };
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
      fail_receipt_reading: {
        Args: { p_reading_id: string; p_reason: string; p_receipt_id: string };
        Returns: undefined;
      };
      find_barcode: {
        Args: { p_barcode: string; p_household_id: string };
        Returns: {
          brand: string;
          category_id: string;
          default_unit: Database["public"]["Enums"]["measurement_unit"];
          pack_quantity: number;
          pack_unit: Database["public"]["Enums"]["measurement_unit"];
          product_name: string;
        }[];
      };
      finish_shopping: {
        Args: {
          p_allow_duplicate?: boolean;
          p_discount_total?: number;
          p_items: Json;
          p_list_id: string;
          p_payment_method?: Database["public"]["Enums"]["payment_method"];
          p_purchased_on: string;
          p_request_id: string;
          p_store_name?: string;
          p_taxes?: Json;
          p_total?: number;
        };
        Returns: undefined;
      };
      mark_notifications_read: { Args: { p_household_id: string; p_keys: string[] }; Returns: undefined };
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
      record_purchase: {
        Args: {
          p_allow_duplicate?: boolean;
          p_discount_total?: number;
          p_household_id: string;
          p_items?: Json;
          p_payment_method?: Database["public"]["Enums"]["payment_method"];
          p_purchased_on: string;
          p_request_id: string;
          p_store_name?: string;
          p_taxes?: Json;
          p_total: number;
        };
        Returns: string;
      };
      remove_household_member: { Args: { p_member_id: string }; Returns: undefined };
      remove_inventory_batch: { Args: { p_batch_id: string; p_request_id: string }; Returns: string };
      remove_meal: { Args: { p_meal_id: string }; Returns: undefined };
      remove_price_alert: { Args: { p_alert_id: string }; Returns: undefined };
      remove_product: { Args: { p_product_id: string }; Returns: undefined };
      remove_product_category: { Args: { p_category_id: string }; Returns: undefined };
      remove_shopping_item: { Args: { p_item_id: string }; Returns: undefined };
      remove_shopping_list: { Args: { p_list_id: string }; Returns: undefined };
      remove_storage_location: { Args: { p_location_id: string }; Returns: undefined };
      rename_shopping_list: { Args: { p_list_id: string; p_name: string }; Returns: undefined };
      revoke_household_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      save_food_rules: {
        Args: {
          p_allergies?: string[];
          p_avoided?: string[];
          p_cuisines?: string[];
          p_diets?: string[];
          p_disliked?: string[];
          p_household_id: string;
          p_notes?: string;
          p_staples?: string[];
        };
        Returns: undefined;
      };
      save_price_check: { Args: { p_alert_id: string; p_city: string; p_offer?: Json }; Returns: boolean };
      save_receipt_reading: {
        Args: {
          p_discount_total?: number;
          p_items: Json;
          p_purchased_on?: string;
          p_reading_id: string;
          p_receipt_id: string;
          p_store_name?: string;
          p_taxes?: Json;
          p_total?: number;
        };
        Returns: undefined;
      };
      save_recipe: { Args: { p_household_id: string; p_recipe: Json; p_recipe_id: string }; Returns: string };
      set_budget: { Args: { p_amount?: number; p_household_id: string }; Returns: undefined };
      set_favourite_recipe: {
        Args: { p_household_id: string; p_is_favourite: boolean; p_recipe_id: string };
        Returns: undefined;
      };
      set_money_visibility: {
        Args: { p_household_id: string; p_minimum_role: Database["public"]["Enums"]["household_role"] };
        Returns: undefined;
      };
      set_shopping_item_bought: { Args: { p_is_bought: boolean; p_item_id: string }; Returns: undefined };
      start_my_export: { Args: Record<PropertyKey, never>; Returns: undefined };
      start_price_check: {
        Args: { p_household_id: string };
        Returns: {
          alert_id: string;
          alert_name: string;
        }[];
      };
      start_receipt_reading: { Args: { p_receipt_id: string }; Returns: string };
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
      undo_cooking: { Args: { p_meal_id: string }; Returns: undefined };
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
      update_meal: {
        Args: {
          p_meal_id: string;
          p_meal_type: Database["public"]["Enums"]["meal_type"];
          p_planned_on: string;
          p_recipe_id?: string;
          p_servings: number;
          p_title?: string;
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
      update_purchase: {
        Args: {
          p_discount_total?: number;
          p_items: Json;
          p_payment_method?: Database["public"]["Enums"]["payment_method"];
          p_purchase_id: string;
          p_purchased_on: string;
          p_store_name?: string;
          p_taxes?: Json;
          p_total: number;
        };
        Returns: undefined;
      };
      update_shopping_item: {
        Args: {
          p_category_id?: string;
          p_item_id: string;
          p_name: string;
          p_note?: string;
          p_quantity?: number;
          p_unit?: Database["public"]["Enums"]["measurement_unit"];
        };
        Returns: undefined;
      };
    };
    Enums: {
      barcode_source: "manual" | "open_food_facts";
      batch_date_type: "expiry" | "best_before" | "none";
      expense_kind: "category" | "unsorted" | "tax" | "discount";
      freshness: "expired" | "past_best_before" | "today" | "urgent" | "soon" | "fresh" | "undated";
      household_role: "viewer" | "member" | "administrator" | "owner";
      inventory_movement_kind: "added" | "consumed" | "discarded" | "adjusted" | "transferred";
      meal_type: "breakfast" | "lunch" | "dinner" | "snack";
      measurement_unit: "g" | "kg" | "oz" | "lb" | "ml" | "l" | "fl_oz" | "item";
      payment_method: "cash" | "debit" | "credit" | "gift_card" | "other";
      purchase_source: "receipt" | "shopping_list" | "manual";
      receipt_item_decision: "pending" | "accepted" | "ignored";
      receipt_status: "uploaded" | "processing" | "review_required" | "completed" | "failed";
      recipe_difficulty: "easy" | "medium" | "hard";
      recipe_source: "curated" | "ai";
      recipe_unit: "item" | "g" | "kg" | "oz" | "lb" | "ml" | "l" | "fl_oz" | "tsp" | "tbsp" | "cup";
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
      barcode_source: ["manual", "open_food_facts"],
      batch_date_type: ["expiry", "best_before", "none"],
      expense_kind: ["category", "unsorted", "tax", "discount"],
      freshness: ["expired", "past_best_before", "today", "urgent", "soon", "fresh", "undated"],
      household_role: ["viewer", "member", "administrator", "owner"],
      inventory_movement_kind: ["added", "consumed", "discarded", "adjusted", "transferred"],
      meal_type: ["breakfast", "lunch", "dinner", "snack"],
      measurement_unit: ["g", "kg", "oz", "lb", "ml", "l", "fl_oz", "item"],
      payment_method: ["cash", "debit", "credit", "gift_card", "other"],
      purchase_source: ["receipt", "shopping_list", "manual"],
      receipt_item_decision: ["pending", "accepted", "ignored"],
      receipt_status: ["uploaded", "processing", "review_required", "completed", "failed"],
      recipe_difficulty: ["easy", "medium", "hard"],
      recipe_source: ["curated", "ai"],
      recipe_unit: ["item", "g", "kg", "oz", "lb", "ml", "l", "fl_oz", "tsp", "tbsp", "cup"],
    },
  },
} as const;
