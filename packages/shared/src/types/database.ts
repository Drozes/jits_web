export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_deletion_pending_objects: {
        Row: {
          athlete_id: string;
          bucket_id: string;
          created_at: string;
          object_name: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          bucket_id: string;
          created_at?: string;
          object_name: string;
        };
        Update: {
          athlete_id?: string;
          bucket_id?: string;
          created_at?: string;
          object_name?: string;
        };
        Relationships: [];
      };
      admin_audit: {
        Row: {
          action: string;
          actor_athlete_id: string | null;
          created_at: string;
          id: string;
          payload: Json | null;
          target_id: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_athlete_id?: string | null;
          created_at?: string;
          id?: string;
          payload?: Json | null;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          actor_athlete_id?: string | null;
          created_at?: string;
          id?: string;
          payload?: Json | null;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "admin_audit_actor_athlete_id_fkey";
            columns: ["actor_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_cards: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          notes: string | null;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_version_policy: {
        Row: {
          created_at: string;
          message: string | null;
          min_supported_version: string;
          platform: string;
          recommended_version: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          message?: string | null;
          min_supported_version?: string;
          platform: string;
          recommended_version?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          message?: string | null;
          min_supported_version?: string;
          platform?: string;
          recommended_version?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      arena_nearby_cache: {
        Row: {
          athlete_id: string;
          evaluated_at: string;
          result: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          evaluated_at?: string;
          result: NonNullable<Json>;
        };
        Update: {
          athlete_id?: string;
          evaluated_at?: string;
          result?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "arena_nearby_cache_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: true;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_avatars: {
        Row: {
          athlete_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          model_used: string;
          prompt_used: string | null;
          storage_path: string;
          style: string;
          video_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          model_used: string;
          prompt_used?: string | null;
          storage_path: string;
          style: string;
          video_id?: string | null;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          model_used?: string;
          prompt_used?: string | null;
          storage_path?: string;
          style?: string;
          video_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_avatars_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_avatars_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_friendship_removals: {
        Row: {
          athlete_a: string;
          athlete_b: string;
          removed_at: string;
          removed_by: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_a: string;
          athlete_b: string;
          removed_at?: string;
          removed_by: string;
        };
        Update: {
          athlete_a?: string;
          athlete_b?: string;
          removed_at?: string;
          removed_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_friendship_removals_athlete_a_fkey";
            columns: ["athlete_a"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_friendship_removals_athlete_b_fkey";
            columns: ["athlete_b"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_friendship_removals_removed_by_fkey";
            columns: ["removed_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_friendships: {
        Row: {
          athlete_a: string;
          athlete_b: string;
          created_at: string;
          invite_id: string | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_a: string;
          athlete_b: string;
          created_at?: string;
          invite_id?: string | null;
          source: string;
        };
        Update: {
          athlete_a?: string;
          athlete_b?: string;
          created_at?: string;
          invite_id?: string | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_friendships_athlete_a_fkey";
            columns: ["athlete_a"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_friendships_athlete_b_fkey";
            columns: ["athlete_b"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_friendships_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_live_sessions: {
        Row: {
          accuracy_m: number | null;
          athlete_id: string;
          ended_reason: string | null;
          id: number;
          lat: number | null;
          lng: number | null;
          location_captured_at: string | null;
          platform: string | null;
          went_live_at: string;
          went_offline_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          athlete_id: string;
          ended_reason?: string | null;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          location_captured_at?: string | null;
          platform?: string | null;
          went_live_at?: string;
          went_offline_at?: string | null;
        };
        Update: {
          accuracy_m?: number | null;
          athlete_id?: string;
          ended_reason?: string | null;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          location_captured_at?: string | null;
          platform?: string | null;
          went_live_at?: string;
          went_offline_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_live_sessions_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      athlete_location_events: {
        Row: {
          accuracy_m: number | null;
          app_version: string | null;
          athlete_id: string;
          created_at: string;
          distance_m: number | null;
          event: string;
          id: number;
          lat: number | null;
          lng: number | null;
          match_id: string | null;
          occurred_at: string | null;
          outcome: string;
          platform: string | null;
          source: string | null;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          app_version?: string | null;
          athlete_id: string;
          created_at?: string;
          distance_m?: number | null;
          event: string;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          match_id?: string | null;
          occurred_at?: string | null;
          outcome: string;
          platform?: string | null;
          source?: string | null;
        };
        Update: {
          accuracy_m?: number | null;
          app_version?: string | null;
          athlete_id?: string;
          created_at?: string;
          distance_m?: number | null;
          event?: string;
          id?: never;
          lat?: number | null;
          lng?: number | null;
          match_id?: string | null;
          occurred_at?: string | null;
          outcome?: string;
          platform?: string | null;
          source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "athlete_location_events_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_location_events_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "athlete_location_events_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      athletes: {
        Row: {
          activated_at: string | null;
          ai_processing_consent_at: string | null;
          ai_processing_consent_version: string | null;
          auth_user_id: string | null;
          avatar_url: string | null;
          city: string | null;
          created_at: string;
          current_elo: number;
          current_weight: number | null;
          date_of_birth: string | null;
          default_still_url: string | null;
          display_name: string;
          first_name: string | null;
          free_agent: boolean;
          gender: string | null;
          hidden_from_rankings: boolean;
          highest_elo: number;
          id: string;
          instagram_handle: string | null;
          is_bot: boolean;
          is_scoutable: boolean;
          last_name: string | null;
          looking_for_casual: boolean;
          looking_for_ranked: boolean;
          platform_role: Database["public"]["Enums"]["platform_role"];
          practice_match_completed_at: string | null;
          practice_match_offered_at: string | null;
          primary_gym_id: string | null;
          profile_photo_url: string | null;
          rated_match_count: number;
          rating: number;
          rating_last_rated_at: string | null;
          rating_rd: number;
          rating_volatility: number;
          role: Database["public"]["Enums"]["athlete_role"];
          status: string;
          timekeeper_credit_opt_out: boolean;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          ai_processing_consent_at?: string | null;
          ai_processing_consent_version?: string | null;
          auth_user_id?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          created_at?: string;
          current_elo?: number;
          current_weight?: number | null;
          date_of_birth?: string | null;
          default_still_url?: string | null;
          display_name: string;
          first_name?: string | null;
          free_agent?: boolean;
          gender?: string | null;
          hidden_from_rankings?: boolean;
          highest_elo?: number;
          id?: string;
          instagram_handle?: string | null;
          is_bot?: boolean;
          is_scoutable?: boolean;
          last_name?: string | null;
          looking_for_casual?: boolean;
          looking_for_ranked?: boolean;
          platform_role?: Database["public"]["Enums"]["platform_role"];
          practice_match_completed_at?: string | null;
          practice_match_offered_at?: string | null;
          primary_gym_id?: string | null;
          profile_photo_url?: string | null;
          rated_match_count?: number;
          rating?: number;
          rating_last_rated_at?: string | null;
          rating_rd?: number;
          rating_volatility?: number;
          role?: Database["public"]["Enums"]["athlete_role"];
          status?: string;
          timekeeper_credit_opt_out?: boolean;
        };
        Update: {
          activated_at?: string | null;
          ai_processing_consent_at?: string | null;
          ai_processing_consent_version?: string | null;
          auth_user_id?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          created_at?: string;
          current_elo?: number;
          current_weight?: number | null;
          date_of_birth?: string | null;
          default_still_url?: string | null;
          display_name?: string;
          first_name?: string | null;
          free_agent?: boolean;
          gender?: string | null;
          hidden_from_rankings?: boolean;
          highest_elo?: number;
          id?: string;
          instagram_handle?: string | null;
          is_bot?: boolean;
          is_scoutable?: boolean;
          last_name?: string | null;
          looking_for_casual?: boolean;
          looking_for_ranked?: boolean;
          platform_role?: Database["public"]["Enums"]["platform_role"];
          practice_match_completed_at?: string | null;
          practice_match_offered_at?: string | null;
          primary_gym_id?: string | null;
          profile_photo_url?: string | null;
          rated_match_count?: number;
          rating?: number;
          rating_last_rated_at?: string | null;
          rating_rd?: number;
          rating_volatility?: number;
          role?: Database["public"]["Enums"]["athlete_role"];
          status?: string;
          timekeeper_credit_opt_out?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "fk_athletes_primary_gym";
            columns: ["primary_gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      challenge_timekeeper_picks: {
        Row: {
          challenge_id: string;
          created_at: string;
          invitee_id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          created_at?: string;
          invitee_id: string;
          position: number;
        };
        Update: {
          challenge_id?: string;
          created_at?: string;
          invitee_id?: string;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_timekeeper_picks_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "challenge_timekeeper_picks_invitee_id_fkey";
            columns: ["invitee_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      challenges: {
        Row: {
          challenger_id: string;
          challenger_ow_capable: boolean;
          challenger_tk_capable: boolean;
          challenger_tk2_capable: boolean;
          challenger_weight: number | null;
          created_at: string;
          expires_at: string;
          expiry_notified_at: string | null;
          id: string;
          invite_id: string | null;
          match_type: Database["public"]["Enums"]["match_type_enum"];
          opponent_id: string;
          opponent_ow_capable: boolean;
          opponent_tk_capable: boolean;
          opponent_tk2_capable: boolean;
          opponent_weight: number | null;
          proposed_gym_id: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          challenger_id: string;
          challenger_ow_capable?: boolean;
          challenger_tk_capable?: boolean;
          challenger_tk2_capable?: boolean;
          challenger_weight?: number | null;
          created_at?: string;
          expires_at?: string;
          expiry_notified_at?: string | null;
          id?: string;
          invite_id?: string | null;
          match_type: Database["public"]["Enums"]["match_type_enum"];
          opponent_id: string;
          opponent_ow_capable?: boolean;
          opponent_tk_capable?: boolean;
          opponent_tk2_capable?: boolean;
          opponent_weight?: number | null;
          proposed_gym_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          challenger_id?: string;
          challenger_ow_capable?: boolean;
          challenger_tk_capable?: boolean;
          challenger_tk2_capable?: boolean;
          challenger_weight?: number | null;
          created_at?: string;
          expires_at?: string;
          expiry_notified_at?: string | null;
          id?: string;
          invite_id?: string | null;
          match_type?: Database["public"]["Enums"]["match_type_enum"];
          opponent_id?: string;
          opponent_ow_capable?: boolean;
          opponent_tk_capable?: boolean;
          opponent_tk2_capable?: boolean;
          opponent_weight?: number | null;
          proposed_gym_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenges_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_challenges_challenger";
            columns: ["challenger_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_challenges_gym";
            columns: ["proposed_gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_challenges_opponent";
            columns: ["opponent_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      client_settings: {
        Row: {
          created_at: string;
          description: string | null;
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      content_reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: string;
          reported_athlete_id: string | null;
          reporter_id: string;
          resolution_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: string;
          reported_athlete_id?: string | null;
          reporter_id: string;
          resolution_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: string;
          reported_athlete_id?: string | null;
          reporter_id?: string;
          resolution_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_reports_reported_athlete_id_fkey";
            columns: ["reported_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reports_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_participants: {
        Row: {
          athlete_id: string;
          conversation_id: string;
          joined_at: string;
          last_read_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          conversation_id: string;
          joined_at?: string;
          last_read_at?: string;
        };
        Update: {
          athlete_id?: string;
          conversation_id?: string;
          joined_at?: string;
          last_read_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fk_cp_athlete";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_cp_conversation";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          gym_id: string | null;
          id: string;
          type: Database["public"]["Enums"]["conversation_type_enum"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id?: string | null;
          id?: string;
          type: Database["public"]["Enums"]["conversation_type_enum"];
        };
        Update: {
          created_at?: string;
          gym_id?: string | null;
          id?: string;
          type?: Database["public"]["Enums"]["conversation_type_enum"];
        };
        Relationships: [
          {
            foreignKeyName: "fk_conversations_gym";
            columns: ["gym_id"];
            isOneToOne: true;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      elo_history: {
        Row: {
          athlete_id: string;
          created_at: string;
          delta: number;
          id: string;
          match_id: string;
          rating_after: number;
          rating_before: number;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          delta: number;
          id?: string;
          match_id: string;
          rating_after: number;
          rating_before: number;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          delta?: number;
          id?: string;
          match_id?: string;
          rating_after?: number;
          rating_before?: number;
        };
        Relationships: [
          {
            foreignKeyName: "fk_elo_history_athlete";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_elo_history_match";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_elo_history_match";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      feature_flags: {
        Row: {
          created_at: string;
          description: string | null;
          enabled: boolean;
          key: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          key: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          key?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      founder_allowlist: {
        Row: {
          created_at: string;
          email: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          note?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          note?: string | null;
        };
        Relationships: [];
      };
      friend_requests: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          recipient_id: string;
          requester_id: string;
          responded_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          recipient_id: string;
          requester_id: string;
          responded_at?: string | null;
          status: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          recipient_id?: string;
          requester_id?: string;
          responded_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friend_requests_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friend_requests_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_city_requests: {
        Row: {
          athlete_id: string | null;
          city_text: string;
          created_at: string;
          gym_name: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          athlete_id?: string | null;
          city_text: string;
          created_at?: string;
          gym_name?: string | null;
          id?: never;
        };
        Update: {
          athlete_id?: string | null;
          city_text?: string;
          created_at?: string;
          gym_name?: string | null;
          id?: never;
        };
        Relationships: [
          {
            foreignKeyName: "gym_city_requests_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_managers: {
        Row: {
          athlete_id: string;
          granted_at: string;
          granted_by: string | null;
          gym_id: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          granted_at?: string;
          granted_by?: string | null;
          gym_id: string;
          id?: string;
        };
        Update: {
          athlete_id?: string;
          granted_at?: string;
          granted_by?: string | null;
          gym_id?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_managers_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gym_managers_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gym_managers_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_merge_log: {
        Row: {
          actor_athlete_id: string;
          athlete_ids: string[];
          created_at: string;
          id: number;
          merged_gym_id: string;
          previous_status: string;
          target_gym_id: string;
          undone_at: string | null;
          undone_by: string | null;
          via: string;
        };
        ComputedFields: never;
        Insert: {
          actor_athlete_id: string;
          athlete_ids: string[];
          created_at?: string;
          id?: never;
          merged_gym_id: string;
          previous_status: string;
          target_gym_id: string;
          undone_at?: string | null;
          undone_by?: string | null;
          via: string;
        };
        Update: {
          actor_athlete_id?: string;
          athlete_ids?: string[];
          created_at?: string;
          id?: never;
          merged_gym_id?: string;
          previous_status?: string;
          target_gym_id?: string;
          undone_at?: string | null;
          undone_by?: string | null;
          via?: string;
        };
        Relationships: [];
      };
      gym_name_blocklist: {
        Row: {
          word: string;
        };
        ComputedFields: never;
        Insert: {
          word: string;
        };
        Update: {
          word?: string;
        };
        Relationships: [];
      };
      gym_schedules: {
        Row: {
          created_at: string;
          created_by: string;
          day_of_week: number;
          end_time: string;
          gym_id: string;
          id: string;
          is_active: boolean;
          notes: string | null;
          start_time: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          day_of_week: number;
          end_time: string;
          gym_id: string;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          start_time: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          day_of_week?: number;
          end_time?: string;
          gym_id?: string;
          id?: string;
          is_active?: boolean;
          notes?: string | null;
          start_time?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_schedules_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gym_schedules_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gyms: {
        Row: {
          address: string | null;
          city: string | null;
          city_key: string;
          core_key: string;
          country: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          instagram_handle: string | null;
          is_verified: boolean;
          latitude: number | null;
          longitude: number | null;
          merged_into_id: string | null;
          name: string;
          normalized_name: string;
          normalizer_version: number;
          region: string | null;
          retired_at: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          staff_claim_athlete_id: string | null;
          status: string;
          three_alerted_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city?: string | null;
          city_key: string;
          core_key: string;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          instagram_handle?: string | null;
          is_verified?: boolean;
          latitude?: number | null;
          longitude?: number | null;
          merged_into_id?: string | null;
          name: string;
          normalized_name: string;
          normalizer_version: number;
          region?: string | null;
          retired_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_claim_athlete_id?: string | null;
          status?: string;
          three_alerted_at?: string | null;
        };
        Update: {
          address?: string | null;
          city?: string | null;
          city_key?: string;
          core_key?: string;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          instagram_handle?: string | null;
          is_verified?: boolean;
          latitude?: number | null;
          longitude?: number | null;
          merged_into_id?: string | null;
          name?: string;
          normalized_name?: string;
          normalizer_version?: number;
          region?: string | null;
          retired_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_claim_athlete_id?: string | null;
          status?: string;
          three_alerted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gyms_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gyms_merged_into_id_fkey";
            columns: ["merged_into_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gyms_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gyms_staff_claim_athlete_id_fkey";
            columns: ["staff_claim_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_rebuild_items: {
        Row: {
          armed_at: string | null;
          athlete_id: string;
          bell_moved_id: string | null;
          bell_moved_version: number | null;
          created_at: string;
          detail: string | null;
          ended_at: string | null;
          promoted_at: string | null;
          rebuild_id: string;
          replaced_highlight_id: string | null;
          replaced_live_render_total: number | null;
          selection: Json | null;
          status: string;
          updated_at: string;
          vessel_case: string | null;
          vessel_id: string | null;
          vessel_stash: Json | null;
        };
        ComputedFields: never;
        Insert: {
          armed_at?: string | null;
          athlete_id: string;
          bell_moved_id?: string | null;
          bell_moved_version?: number | null;
          created_at?: string;
          detail?: string | null;
          ended_at?: string | null;
          promoted_at?: string | null;
          rebuild_id: string;
          replaced_highlight_id?: string | null;
          replaced_live_render_total?: number | null;
          selection?: Json | null;
          status?: string;
          updated_at?: string;
          vessel_case?: string | null;
          vessel_id?: string | null;
          vessel_stash?: Json | null;
        };
        Update: {
          armed_at?: string | null;
          athlete_id?: string;
          bell_moved_id?: string | null;
          bell_moved_version?: number | null;
          created_at?: string;
          detail?: string | null;
          ended_at?: string | null;
          promoted_at?: string | null;
          rebuild_id?: string;
          replaced_highlight_id?: string | null;
          replaced_live_render_total?: number | null;
          selection?: Json | null;
          status?: string;
          updated_at?: string;
          vessel_case?: string | null;
          vessel_id?: string | null;
          vessel_stash?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "highlight_rebuild_items_rebuild_id_fkey";
            columns: ["rebuild_id"];
            isOneToOne: false;
            referencedRelation: "highlight_rebuilds";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_rebuild_items_vessel_id_fkey";
            columns: ["vessel_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_rebuilds: {
        Row: {
          abort_detail: string | null;
          abort_reason: string | null;
          allow_single_angle: boolean;
          angles_used: string[] | null;
          attempt: number;
          completed_at: string | null;
          created_at: string;
          ended_at: string | null;
          gate_written: boolean;
          id: string;
          match_id: string;
          note: string | null;
          plan_id: string | null;
          plan_version: number | null;
          planned_at: string | null;
          primary_video_id: string | null;
          request_snapshot: Json | null;
          requested_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          abort_detail?: string | null;
          abort_reason?: string | null;
          allow_single_angle?: boolean;
          angles_used?: string[] | null;
          attempt?: number;
          completed_at?: string | null;
          created_at?: string;
          ended_at?: string | null;
          gate_written?: boolean;
          id?: string;
          match_id: string;
          note?: string | null;
          plan_id?: string | null;
          plan_version?: number | null;
          planned_at?: string | null;
          primary_video_id?: string | null;
          request_snapshot?: Json | null;
          requested_at?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          abort_detail?: string | null;
          abort_reason?: string | null;
          allow_single_angle?: boolean;
          angles_used?: string[] | null;
          attempt?: number;
          completed_at?: string | null;
          created_at?: string;
          ended_at?: string | null;
          gate_written?: boolean;
          id?: string;
          match_id?: string;
          note?: string | null;
          plan_id?: string | null;
          plan_version?: number | null;
          planned_at?: string | null;
          primary_video_id?: string | null;
          request_snapshot?: Json | null;
          requested_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "highlight_rebuilds_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_rebuilds_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "highlight_rebuilds_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "match_highlight_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_result_rerender_queue: {
        Row: {
          attempts: number;
          last_result: Json | null;
          last_run_at: string | null;
          match_id: string;
          requested_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          last_result?: Json | null;
          last_run_at?: string | null;
          match_id: string;
          requested_at?: string;
        };
        Update: {
          attempts?: number;
          last_result?: Json | null;
          last_run_at?: string | null;
          match_id?: string;
          requested_at?: string;
        };
        Relationships: [];
      };
      invite_attributions: {
        Row: {
          attributed_at: string;
          channel: string | null;
          first_touch_at: string;
          gateway: string;
          invite_id: string | null;
          invite_kind: string;
          invite_status_at_attribution: string;
          invitee_athlete_id: string;
          inviter_athlete_id: string | null;
          inviter_athlete_id_snapshot: string;
          platform: string;
        };
        ComputedFields: never;
        Insert: {
          attributed_at?: string;
          channel?: string | null;
          first_touch_at: string;
          gateway: string;
          invite_id?: string | null;
          invite_kind: string;
          invite_status_at_attribution: string;
          invitee_athlete_id: string;
          inviter_athlete_id?: string | null;
          inviter_athlete_id_snapshot: string;
          platform: string;
        };
        Update: {
          attributed_at?: string;
          channel?: string | null;
          first_touch_at?: string;
          gateway?: string;
          invite_id?: string | null;
          invite_kind?: string;
          invite_status_at_attribution?: string;
          invitee_athlete_id?: string;
          inviter_athlete_id?: string | null;
          inviter_athlete_id_snapshot?: string;
          platform?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invite_attributions_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invite_attributions_invitee_athlete_id_fkey";
            columns: ["invitee_athlete_id"];
            isOneToOne: true;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invite_attributions_inviter_athlete_id_fkey";
            columns: ["inviter_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      invite_code_attempts: {
        Row: {
          athlete_id: string;
          attempted_at: string;
          code: string | null;
          id: number;
          success: boolean;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          attempted_at?: string;
          code?: string | null;
          id?: never;
          success: boolean;
        };
        Update: {
          athlete_id?: string;
          attempted_at?: string;
          code?: string | null;
          id?: never;
          success?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "invite_code_attempts_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      invite_events: {
        Row: {
          actor_athlete_id: string | null;
          created_at: string;
          detail: NonNullable<Json>;
          id: number;
          invite_id: string | null;
          step: string;
        };
        ComputedFields: never;
        Insert: {
          actor_athlete_id?: string | null;
          created_at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          invite_id?: string | null;
          step: string;
        };
        Update: {
          actor_athlete_id?: string | null;
          created_at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          invite_id?: string | null;
          step?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invite_events_actor_athlete_id_fkey";
            columns: ["actor_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invite_events_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
        ];
      };
      invites: {
        Row: {
          challenge_id: string | null;
          claimed_at: string | null;
          claimed_by: string | null;
          code_expires_at: string | null;
          created_at: string;
          entry_point: string | null;
          id: string;
          inviter_id: string;
          inviter_ow_capable: boolean;
          inviter_tk_capable: boolean;
          inviter_tk2_capable: boolean;
          kind: string;
          link_expires_at: string | null;
          public_token: string | null;
          revoked_at: string | null;
          short_code: string | null;
          status: string;
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string | null;
          claimed_at?: string | null;
          claimed_by?: string | null;
          code_expires_at?: string | null;
          created_at?: string;
          entry_point?: string | null;
          id?: string;
          inviter_id: string;
          inviter_ow_capable?: boolean;
          inviter_tk_capable?: boolean;
          inviter_tk2_capable?: boolean;
          kind: string;
          link_expires_at?: string | null;
          public_token?: string | null;
          revoked_at?: string | null;
          short_code?: string | null;
          status?: string;
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          challenge_id?: string | null;
          claimed_at?: string | null;
          claimed_by?: string | null;
          code_expires_at?: string | null;
          created_at?: string;
          entry_point?: string | null;
          id?: string;
          inviter_id?: string;
          inviter_ow_capable?: boolean;
          inviter_tk_capable?: boolean;
          inviter_tk2_capable?: boolean;
          kind?: string;
          link_expires_at?: string | null;
          public_token?: string | null;
          revoked_at?: string | null;
          short_code?: string | null;
          status?: string;
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invites_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: true;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invites_claimed_by_fkey";
            columns: ["claimed_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invites_inviter_id_fkey";
            columns: ["inviter_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_acceptances: {
        Row: {
          accepted_at: string;
          accepted_injury_waiver: boolean;
          accepted_terms: boolean;
          app_version: string | null;
          athlete_id: string;
          flow: string;
          id: string;
          platform: string;
          privacy_version: string;
          terms_version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          accepted_injury_waiver: boolean;
          accepted_terms: boolean;
          app_version?: string | null;
          athlete_id: string;
          flow: string;
          id?: string;
          platform: string;
          privacy_version: string;
          terms_version: string;
        };
        Update: {
          accepted_at?: string;
          accepted_injury_waiver?: boolean;
          accepted_terms?: boolean;
          app_version?: string | null;
          athlete_id?: string;
          flow?: string;
          id?: string;
          platform?: string;
          privacy_version?: string;
          terms_version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      legal_document_versions: {
        Row: {
          created_at: string;
          document: string;
          effective_date: string;
          is_current: boolean;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document: string;
          effective_date: string;
          is_current?: boolean;
          version: string;
        };
        Update: {
          created_at?: string;
          document?: string;
          effective_date?: string;
          is_current?: boolean;
          version?: string;
        };
        Relationships: [];
      };
      match_analyses: {
        Row: {
          angle_scores: NonNullable<Json>;
          angles_used: string[];
          created_at: string;
          error_message: string | null;
          identity_map: NonNullable<Json>;
          key_moments: NonNullable<Json>;
          match_id: string;
          model: string | null;
          primary_video_id: string | null;
          prompt_version: string | null;
          scoring_moments: NonNullable<Json>;
          source_plan_id: string | null;
          status: string;
          summary: string | null;
          technique_tags: NonNullable<Json>;
          updated_at: string;
          usage: Json | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          angle_scores?: NonNullable<Json>;
          angles_used?: string[];
          created_at?: string;
          error_message?: string | null;
          identity_map?: NonNullable<Json>;
          key_moments?: NonNullable<Json>;
          match_id: string;
          model?: string | null;
          primary_video_id?: string | null;
          prompt_version?: string | null;
          scoring_moments?: NonNullable<Json>;
          source_plan_id?: string | null;
          status?: string;
          summary?: string | null;
          technique_tags?: NonNullable<Json>;
          updated_at?: string;
          usage?: Json | null;
          version?: number;
        };
        Update: {
          angle_scores?: NonNullable<Json>;
          angles_used?: string[];
          created_at?: string;
          error_message?: string | null;
          identity_map?: NonNullable<Json>;
          key_moments?: NonNullable<Json>;
          match_id?: string;
          model?: string | null;
          primary_video_id?: string | null;
          prompt_version?: string | null;
          scoring_moments?: NonNullable<Json>;
          source_plan_id?: string | null;
          status?: string;
          summary?: string | null;
          technique_tags?: NonNullable<Json>;
          updated_at?: string;
          usage?: Json | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "match_analyses_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_analyses_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_analyses_primary_video_id_fkey";
            columns: ["primary_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      match_confirmations: {
        Row: {
          athlete_id: string;
          auto_confirmed: boolean;
          confirmed: boolean;
          created_at: string;
          id: string;
          match_id: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          auto_confirmed?: boolean;
          confirmed?: boolean;
          created_at?: string;
          id?: string;
          match_id: string;
        };
        Update: {
          athlete_id?: string;
          auto_confirmed?: boolean;
          confirmed?: boolean;
          created_at?: string;
          id?: string;
          match_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_confirmations_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_confirmations_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_confirmations_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_disputes: {
        Row: {
          created_at: string;
          id: string;
          match_id: string;
          raised_by: string;
          reason: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          match_id: string;
          raised_by: string;
          reason?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          match_id?: string;
          raised_by?: string;
          reason?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_disputes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_disputes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_disputes_raised_by_fkey";
            columns: ["raised_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_disputes_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_footage_verdicts: {
        Row: {
          angles_false: number;
          angles_total: number;
          angles_true: number;
          angles_unknown: number;
          cleared_at: string | null;
          first_flagged_at: string | null;
          flag_count: number;
          flagged_at: string | null;
          match_id: string;
          no_jiujitsu: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          angles_false?: number;
          angles_total?: number;
          angles_true?: number;
          angles_unknown?: number;
          cleared_at?: string | null;
          first_flagged_at?: string | null;
          flag_count?: number;
          flagged_at?: string | null;
          match_id: string;
          no_jiujitsu?: boolean;
          updated_at?: string;
        };
        Update: {
          angles_false?: number;
          angles_total?: number;
          angles_true?: number;
          angles_unknown?: number;
          cleared_at?: string | null;
          first_flagged_at?: string | null;
          flag_count?: number;
          flagged_at?: string | null;
          match_id?: string;
          no_jiujitsu?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_footage_verdicts_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_footage_verdicts_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_highlight_plans: {
        Row: {
          angles_used: string[] | null;
          claimed_at: string | null;
          created_at: string;
          dispatch_reason: string;
          error_message: string | null;
          id: string;
          invalid_moment_count: number;
          latency_ms: number | null;
          match_id: string;
          model: string | null;
          pending_since: string | null;
          plan_attempts: number;
          plan_total: number;
          primary_video_id: string | null;
          prompt_version: string | null;
          redispatch_count: number;
          redispatched_at: string | null;
          result: Json | null;
          selection: Json | null;
          source_paths: Json | null;
          status: string;
          timeline_duration_ms: number | null;
          updated_at: string;
          usage: Json | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          angles_used?: string[] | null;
          claimed_at?: string | null;
          created_at?: string;
          dispatch_reason?: string;
          error_message?: string | null;
          id?: string;
          invalid_moment_count?: number;
          latency_ms?: number | null;
          match_id: string;
          model?: string | null;
          pending_since?: string | null;
          plan_attempts?: number;
          plan_total?: number;
          primary_video_id?: string | null;
          prompt_version?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          result?: Json | null;
          selection?: Json | null;
          source_paths?: Json | null;
          status?: string;
          timeline_duration_ms?: number | null;
          updated_at?: string;
          usage?: Json | null;
          version?: number;
        };
        Update: {
          angles_used?: string[] | null;
          claimed_at?: string | null;
          created_at?: string;
          dispatch_reason?: string;
          error_message?: string | null;
          id?: string;
          invalid_moment_count?: number;
          latency_ms?: number | null;
          match_id?: string;
          model?: string | null;
          pending_since?: string | null;
          plan_attempts?: number;
          plan_total?: number;
          primary_video_id?: string | null;
          prompt_version?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          result?: Json | null;
          selection?: Json | null;
          source_paths?: Json | null;
          status?: string;
          timeline_duration_ms?: number | null;
          updated_at?: string;
          usage?: Json | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "match_highlight_plans_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_highlight_plans_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_highlight_plans_primary_video_id_fkey";
            columns: ["primary_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      match_media_events: {
        Row: {
          created_at: string;
          id: number;
          match_id: string;
          source: string;
          video_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          match_id: string;
          source: string;
          video_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          match_id?: string;
          source?: string;
          video_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_media_events_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_media_events_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_media_state: {
        Row: {
          angles_used: string[];
          capped_at: string | null;
          created_at: string;
          dispatch_count: number;
          dispatch_reason: string | null;
          dispatched_at: string | null;
          extended_deadline_at: string | null;
          first_analyzed_at: string | null;
          first_dispatched_at: string | null;
          last_tick_failure_at: string | null;
          late_pending: boolean;
          match_id: string;
          plan_version: number | null;
          tick_failures: number;
          updated_at: string;
          wait_deadline_at: string | null;
          wait_extended: boolean;
        };
        ComputedFields: never;
        Insert: {
          angles_used?: string[];
          capped_at?: string | null;
          created_at?: string;
          dispatch_count?: number;
          dispatch_reason?: string | null;
          dispatched_at?: string | null;
          extended_deadline_at?: string | null;
          first_analyzed_at?: string | null;
          first_dispatched_at?: string | null;
          last_tick_failure_at?: string | null;
          late_pending?: boolean;
          match_id: string;
          plan_version?: number | null;
          tick_failures?: number;
          updated_at?: string;
          wait_deadline_at?: string | null;
          wait_extended?: boolean;
        };
        Update: {
          angles_used?: string[];
          capped_at?: string | null;
          created_at?: string;
          dispatch_count?: number;
          dispatch_reason?: string | null;
          dispatched_at?: string | null;
          extended_deadline_at?: string | null;
          first_analyzed_at?: string | null;
          first_dispatched_at?: string | null;
          last_tick_failure_at?: string | null;
          late_pending?: boolean;
          match_id?: string;
          plan_version?: number | null;
          tick_failures?: number;
          updated_at?: string;
          wait_deadline_at?: string | null;
          wait_extended?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "match_media_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_media_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_participants: {
        Row: {
          athlete_id: string;
          elo_after: number | null;
          elo_before: number | null;
          elo_delta: number;
          expected_score: number | null;
          id: string;
          last_rated_at_before: string | null;
          match_id: string;
          outcome:
            Database["public"]["Enums"]["participant_outcome_enum"] | null;
          prior_meetings: number | null;
          rating_after: number | null;
          rating_before: number | null;
          rating_delta: number | null;
          rating_floor_hit: boolean | null;
          rating_model: string | null;
          rating_weight_lbs: number | null;
          rd_after: number | null;
          rd_aged: number | null;
          rd_before: number | null;
          rematch_weight: number | null;
          role: Database["public"]["Enums"]["participant_role_enum"];
          status: string;
          volatility_after: number | null;
          volatility_before: number | null;
          weight_division_gap: number | null;
          weight_offset_points: number | null;
          win_probability: number | null;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          elo_after?: number | null;
          elo_before?: number | null;
          elo_delta?: number;
          expected_score?: number | null;
          id?: string;
          last_rated_at_before?: string | null;
          match_id: string;
          outcome?:
            Database["public"]["Enums"]["participant_outcome_enum"] | null;
          prior_meetings?: number | null;
          rating_after?: number | null;
          rating_before?: number | null;
          rating_delta?: number | null;
          rating_floor_hit?: boolean | null;
          rating_model?: string | null;
          rating_weight_lbs?: number | null;
          rd_after?: number | null;
          rd_aged?: number | null;
          rd_before?: number | null;
          rematch_weight?: number | null;
          role?: Database["public"]["Enums"]["participant_role_enum"];
          status?: string;
          volatility_after?: number | null;
          volatility_before?: number | null;
          weight_division_gap?: number | null;
          weight_offset_points?: number | null;
          win_probability?: number | null;
        };
        Update: {
          athlete_id?: string;
          elo_after?: number | null;
          elo_before?: number | null;
          elo_delta?: number;
          expected_score?: number | null;
          id?: string;
          last_rated_at_before?: string | null;
          match_id?: string;
          outcome?:
            Database["public"]["Enums"]["participant_outcome_enum"] | null;
          prior_meetings?: number | null;
          rating_after?: number | null;
          rating_before?: number | null;
          rating_delta?: number | null;
          rating_floor_hit?: boolean | null;
          rating_model?: string | null;
          rating_weight_lbs?: number | null;
          rd_after?: number | null;
          rd_aged?: number | null;
          rd_before?: number | null;
          rematch_weight?: number | null;
          role?: Database["public"]["Enums"]["participant_role_enum"];
          status?: string;
          volatility_after?: number | null;
          volatility_before?: number | null;
          weight_division_gap?: number | null;
          weight_offset_points?: number | null;
          win_probability?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "fk_participants_athlete";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_participants_match";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_participants_match";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_presence_readings: {
        Row: {
          accuracy_m: number;
          athlete_id: string;
          captured_at: string;
          challenge_id: string | null;
          context: string;
          id: number;
          invite_id: string | null;
          lat: number | null;
          lng: number | null;
          recorded_at: string;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m: number;
          athlete_id: string;
          captured_at?: string;
          challenge_id?: string | null;
          context: string;
          id?: never;
          invite_id?: string | null;
          lat?: number | null;
          lng?: number | null;
          recorded_at?: string;
        };
        Update: {
          accuracy_m?: number;
          athlete_id?: string;
          captured_at?: string;
          challenge_id?: string | null;
          context?: string;
          id?: never;
          invite_id?: string | null;
          lat?: number | null;
          lng?: number | null;
          recorded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_presence_readings_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_presence_readings_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_presence_readings_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
        ];
      };
      match_proximity_checks: {
        Row: {
          accuracy_a_m: number | null;
          accuracy_b_m: number | null;
          athlete_a: string;
          athlete_b: string;
          challenge_id: string;
          checked_at: string;
          context: string;
          distance_m: number | null;
          id: number;
          reason: string | null;
          verdict: string;
        };
        ComputedFields: never;
        Insert: {
          accuracy_a_m?: number | null;
          accuracy_b_m?: number | null;
          athlete_a: string;
          athlete_b: string;
          challenge_id: string;
          checked_at?: string;
          context: string;
          distance_m?: number | null;
          id?: never;
          reason?: string | null;
          verdict: string;
        };
        Update: {
          accuracy_a_m?: number | null;
          accuracy_b_m?: number | null;
          athlete_a?: string;
          athlete_b?: string;
          challenge_id?: string;
          checked_at?: string;
          context?: string;
          distance_m?: number | null;
          id?: never;
          reason?: string | null;
          verdict?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_proximity_checks_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
        ];
      };
      match_ready: {
        Row: {
          athlete_id: string;
          match_id: string;
          ready_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          match_id: string;
          ready_at?: string;
        };
        Update: {
          athlete_id?: string;
          match_id?: string;
          ready_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_ready_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_ready_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_ready_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_recording_intents: {
        Row: {
          athlete_id: string;
          declared_at: string;
          intends_to_record: boolean;
          match_id: string;
          recording_saved_at: string | null;
          recording_saved_bytes: number | null;
          recording_saved_duration_ms: number | null;
          role: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          declared_at?: string;
          intends_to_record: boolean;
          match_id: string;
          recording_saved_at?: string | null;
          recording_saved_bytes?: number | null;
          recording_saved_duration_ms?: number | null;
          role: string;
          updated_at?: string;
        };
        Update: {
          athlete_id?: string;
          declared_at?: string;
          intends_to_record?: boolean;
          match_id?: string;
          recording_saved_at?: string | null;
          recording_saved_bytes?: number | null;
          recording_saved_duration_ms?: number | null;
          role?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_recording_intents_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_recording_intents_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_recording_intents_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_sync_requests: {
        Row: {
          angles_seen: string[];
          attempts: number;
          config_sig: string | null;
          created_at: string;
          detail: string | null;
          elected_by_sync: boolean;
          last_error: string | null;
          last_request_id: number | null;
          last_requested_at: string | null;
          match_id: string;
          primary_video_id: string | null;
          request_sig: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          angles_seen?: string[];
          attempts?: number;
          config_sig?: string | null;
          created_at?: string;
          detail?: string | null;
          elected_by_sync?: boolean;
          last_error?: string | null;
          last_request_id?: number | null;
          last_requested_at?: string | null;
          match_id: string;
          primary_video_id?: string | null;
          request_sig?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          angles_seen?: string[];
          attempts?: number;
          config_sig?: string | null;
          created_at?: string;
          detail?: string | null;
          elected_by_sync?: boolean;
          last_error?: string | null;
          last_request_id?: number | null;
          last_requested_at?: string | null;
          match_id?: string;
          primary_video_id?: string | null;
          request_sig?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_sync_requests_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_sync_requests_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_timekeeper_code_attempts: {
        Row: {
          athlete_id: string;
          attempted_at: string;
          id: number;
          success: boolean;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          attempted_at?: string;
          id?: never;
          success: boolean;
        };
        Update: {
          athlete_id?: string;
          attempted_at?: string;
          id?: never;
          success?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_code_attempts_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_codes: {
        Row: {
          closed_at: string | null;
          code: string;
          consumed_at: string | null;
          consumed_by: string | null;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          match_id: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          code: string;
          consumed_at?: string | null;
          consumed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          match_id: string;
        };
        Update: {
          closed_at?: string | null;
          code?: string;
          consumed_at?: string | null;
          consumed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          match_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_codes_consumed_by_fkey";
            columns: ["consumed_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_codes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_codes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_codes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_timekeeper_find_state: {
        Row: {
          decision_deadline_at: string | null;
          extension_used_at: string | null;
          extension_used_by: string | null;
          match_id: string;
          prepick_seeded_at: string | null;
          swap_used_at: string | null;
          swap_used_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          decision_deadline_at?: string | null;
          extension_used_at?: string | null;
          extension_used_by?: string | null;
          match_id: string;
          prepick_seeded_at?: string | null;
          swap_used_at?: string | null;
          swap_used_by?: string | null;
        };
        Update: {
          decision_deadline_at?: string | null;
          extension_used_at?: string | null;
          extension_used_by?: string | null;
          match_id?: string;
          prepick_seeded_at?: string | null;
          swap_used_at?: string | null;
          swap_used_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_find_state_extension_used_by_fkey";
            columns: ["extension_used_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_find_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_find_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_find_state_swap_used_by_fkey";
            columns: ["swap_used_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_flags: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          match_id: string;
          note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          kind: string;
          match_id: string;
          note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          kind?: string;
          match_id?: string;
          note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_flags_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_flags_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_flags_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_history: {
        Row: {
          id: number;
          left_at: string | null;
          left_reason: string | null;
          match_id: string;
          seated_at: string;
          timekeeper_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          left_at?: string | null;
          left_reason?: string | null;
          match_id: string;
          seated_at: string;
          timekeeper_id: string;
        };
        Update: {
          id?: never;
          left_at?: string | null;
          left_reason?: string | null;
          match_id?: string;
          seated_at?: string;
          timekeeper_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_history_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_history_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_history_timekeeper_id_fkey";
            columns: ["timekeeper_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_presence: {
        Row: {
          backgrounded_at: string | null;
          camera_ready: boolean;
          camera_ready_since: string | null;
          match_id: string;
          seen_at: string;
          timekeeper_id: string;
        };
        ComputedFields: never;
        Insert: {
          backgrounded_at?: string | null;
          camera_ready?: boolean;
          camera_ready_since?: string | null;
          match_id: string;
          seen_at: string;
          timekeeper_id: string;
        };
        Update: {
          backgrounded_at?: string | null;
          camera_ready?: boolean;
          camera_ready_since?: string | null;
          match_id?: string;
          seen_at?: string;
          timekeeper_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_presence_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_presence_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_presence_timekeeper_id_fkey";
            columns: ["timekeeper_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_queue: {
        Row: {
          added_by: string;
          asked_at: string | null;
          closed_at: string | null;
          created_at: string;
          id: number;
          invitee_id: string;
          match_id: string;
          position: number;
          request_id: string | null;
          seat_end_reason: string | null;
          source: string;
          standby_until: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          added_by: string;
          asked_at?: string | null;
          closed_at?: string | null;
          created_at?: string;
          id?: never;
          invitee_id: string;
          match_id: string;
          position: number;
          request_id?: string | null;
          seat_end_reason?: string | null;
          source?: string;
          standby_until?: string | null;
          status?: string;
        };
        Update: {
          added_by?: string;
          asked_at?: string | null;
          closed_at?: string | null;
          created_at?: string;
          id?: never;
          invitee_id?: string;
          match_id?: string;
          position?: number;
          request_id?: string | null;
          seat_end_reason?: string | null;
          source?: string;
          standby_until?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_queue_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_queue_invitee_id_fkey";
            columns: ["invitee_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_queue_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_queue_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_queue_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "match_timekeeper_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_requests: {
        Row: {
          channel: string;
          created_at: string;
          expires_at: string;
          id: string;
          invitee_id: string;
          match_id: string;
          opened_at: string | null;
          requested_by: string;
          responded_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          invitee_id: string;
          match_id: string;
          opened_at?: string | null;
          requested_by: string;
          responded_at?: string | null;
          status: string;
        };
        Update: {
          channel?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invitee_id?: string;
          match_id?: string;
          opened_at?: string | null;
          requested_by?: string;
          responded_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_requests_invitee_id_fkey";
            columns: ["invitee_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_requests_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_requests_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_timekeeper_resumes: {
        Row: {
          last_resumed_at: string;
          match_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_resumed_at: string;
          match_id: string;
        };
        Update: {
          last_resumed_at?: string;
          match_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_resumes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_resumes_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_timekeeper_weight_checks: {
        Row: {
          created_at: string;
          match_id: string;
          status: string;
          subject_id: string;
          timekeeper_id: string;
          updated_at: string;
          weight_seen: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          match_id: string;
          status: string;
          subject_id: string;
          timekeeper_id: string;
          updated_at?: string;
          weight_seen?: number | null;
        };
        Update: {
          created_at?: string;
          match_id?: string;
          status?: string;
          subject_id?: string;
          timekeeper_id?: string;
          updated_at?: string;
          weight_seen?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_timekeeper_weight_checks_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_weight_checks_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_timekeeper_weight_checks_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_timekeeper_weight_checks_timekeeper_id_fkey";
            columns: ["timekeeper_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_upload_reminder_state: {
        Row: {
          created_at: string;
          dismissed_at: string | null;
          last_bytes_confirmed: number | null;
          last_sent_at: string | null;
          match_id: string;
          next_slot: number;
          recipient_id: string;
          recipient_role: string;
          reminder_case: string | null;
          reminders_sent: number;
          stop_reason: string | null;
          stopped_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dismissed_at?: string | null;
          last_bytes_confirmed?: number | null;
          last_sent_at?: string | null;
          match_id: string;
          next_slot?: number;
          recipient_id: string;
          recipient_role: string;
          reminder_case?: string | null;
          reminders_sent?: number;
          stop_reason?: string | null;
          stopped_at?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          dismissed_at?: string | null;
          last_bytes_confirmed?: number | null;
          last_sent_at?: string | null;
          match_id?: string;
          next_slot?: number;
          recipient_id?: string;
          recipient_role?: string;
          reminder_case?: string | null;
          reminders_sent?: number;
          stop_reason?: string | null;
          stopped_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_upload_reminder_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_upload_reminder_state_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_upload_reminder_state_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_video_match_verdicts: {
        Row: {
          analysis_id: string | null;
          id: number;
          match_detected: boolean | null;
          match_id: string;
          match_video_id: string | null;
          no_match_reason: string | null;
          recorded_at: string;
          source: string;
          storage_path: string | null;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          analysis_id?: string | null;
          id?: never;
          match_detected?: boolean | null;
          match_id: string;
          match_video_id?: string | null;
          no_match_reason?: string | null;
          recorded_at?: string;
          source: string;
          storage_path?: string | null;
          uploaded_by?: string | null;
        };
        Update: {
          analysis_id?: string | null;
          id?: never;
          match_detected?: boolean | null;
          match_id?: string;
          match_video_id?: string | null;
          no_match_reason?: string | null;
          recorded_at?: string;
          source?: string;
          storage_path?: string | null;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_video_match_verdicts_match_video_id_fkey";
            columns: ["match_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      match_video_notifications: {
        Row: {
          created_at: string;
          highlight_id: string | null;
          id: string;
          kind: string;
          match_id: string;
          match_label: string | null;
          opponent_name: string | null;
          recipient_id: string;
          recipient_role: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          highlight_id?: string | null;
          id?: string;
          kind: string;
          match_id: string;
          match_label?: string | null;
          opponent_name?: string | null;
          recipient_id: string;
          recipient_role: string;
        };
        Update: {
          created_at?: string;
          highlight_id?: string | null;
          id?: string;
          kind?: string;
          match_id?: string;
          match_label?: string | null;
          opponent_name?: string | null;
          recipient_id?: string;
          recipient_role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_video_notifications_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_video_notifications_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_video_notifications_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_video_notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_video_push_settlements: {
        Row: {
          match_id: string;
          phase: string;
          phase_reason: string | null;
          settled_at: string;
        };
        ComputedFields: never;
        Insert: {
          match_id: string;
          phase: string;
          phase_reason?: string | null;
          settled_at?: string;
        };
        Update: {
          match_id?: string;
          phase?: string;
          phase_reason?: string | null;
          settled_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_video_push_settlements_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_video_push_settlements_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_videos: {
        Row: {
          angle_quality: number | null;
          athlete_left_id: string | null;
          camera_angle: string | null;
          capture_lens: string | null;
          capture_quality: string | null;
          chunk_count: number | null;
          chunks_completed: number;
          created_at: string;
          duration_seconds: number | null;
          error_message: string | null;
          failure_code: string | null;
          file_size_bytes: number | null;
          id: string;
          match_detected: boolean | null;
          match_id: string;
          merge_completed_at: string | null;
          merge_started_at: string | null;
          normalized_path: string | null;
          platform: string;
          platform_asset_id: string | null;
          playback_360_path: string | null;
          playback_profile: string | null;
          playback_url: string | null;
          primary_video_id: string | null;
          record_duration_ms: number | null;
          record_started_at: string | null;
          recorded_by: string | null;
          recording_type: string | null;
          requested_tier: string;
          reslice_total: number;
          slice_attempts: number;
          slice_completed_at: string | null;
          slice_started_at: string | null;
          status: string;
          storage_path: string | null;
          sync_confidence: number | null;
          sync_offset_ms: number | null;
          sync_source: string | null;
          thumbnail_height: number | null;
          thumbnail_url: string | null;
          thumbnail_width: number | null;
          title: string | null;
          updated_at: string;
          upload_bytes_confirmed: number | null;
          upload_bytes_total: number | null;
          upload_heartbeat_at: string | null;
          upload_transport: string | null;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          angle_quality?: number | null;
          athlete_left_id?: string | null;
          camera_angle?: string | null;
          capture_lens?: string | null;
          capture_quality?: string | null;
          chunk_count?: number | null;
          chunks_completed?: number;
          created_at?: string;
          duration_seconds?: number | null;
          error_message?: string | null;
          failure_code?: string | null;
          file_size_bytes?: number | null;
          id?: string;
          match_detected?: boolean | null;
          match_id: string;
          merge_completed_at?: string | null;
          merge_started_at?: string | null;
          normalized_path?: string | null;
          platform?: string;
          platform_asset_id?: string | null;
          playback_360_path?: string | null;
          playback_profile?: string | null;
          playback_url?: string | null;
          primary_video_id?: string | null;
          record_duration_ms?: number | null;
          record_started_at?: string | null;
          recorded_by?: string | null;
          recording_type?: string | null;
          requested_tier?: string;
          reslice_total?: number;
          slice_attempts?: number;
          slice_completed_at?: string | null;
          slice_started_at?: string | null;
          status?: string;
          storage_path?: string | null;
          sync_confidence?: number | null;
          sync_offset_ms?: number | null;
          sync_source?: string | null;
          thumbnail_height?: number | null;
          thumbnail_url?: string | null;
          thumbnail_width?: number | null;
          title?: string | null;
          updated_at?: string;
          upload_bytes_confirmed?: number | null;
          upload_bytes_total?: number | null;
          upload_heartbeat_at?: string | null;
          upload_transport?: string | null;
          uploaded_by: string;
        };
        Update: {
          angle_quality?: number | null;
          athlete_left_id?: string | null;
          camera_angle?: string | null;
          capture_lens?: string | null;
          capture_quality?: string | null;
          chunk_count?: number | null;
          chunks_completed?: number;
          created_at?: string;
          duration_seconds?: number | null;
          error_message?: string | null;
          failure_code?: string | null;
          file_size_bytes?: number | null;
          id?: string;
          match_detected?: boolean | null;
          match_id?: string;
          merge_completed_at?: string | null;
          merge_started_at?: string | null;
          normalized_path?: string | null;
          platform?: string;
          platform_asset_id?: string | null;
          playback_360_path?: string | null;
          playback_profile?: string | null;
          playback_url?: string | null;
          primary_video_id?: string | null;
          record_duration_ms?: number | null;
          record_started_at?: string | null;
          recorded_by?: string | null;
          recording_type?: string | null;
          requested_tier?: string;
          reslice_total?: number;
          slice_attempts?: number;
          slice_completed_at?: string | null;
          slice_started_at?: string | null;
          status?: string;
          storage_path?: string | null;
          sync_confidence?: number | null;
          sync_offset_ms?: number | null;
          sync_source?: string | null;
          thumbnail_height?: number | null;
          thumbnail_url?: string | null;
          thumbnail_width?: number | null;
          title?: string | null;
          updated_at?: string;
          upload_bytes_confirmed?: number | null;
          upload_bytes_total?: number | null;
          upload_heartbeat_at?: string | null;
          upload_transport?: string | null;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_videos_athlete_left_id_fkey";
            columns: ["athlete_left_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_videos_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_videos_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_videos_primary_video_id_fkey";
            columns: ["primary_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_videos_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_videos_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_weight_checks: {
        Row: {
          checker_id: string;
          created_at: string;
          flag_count: number;
          flagged_at: string | null;
          match_id: string;
          reweighed_at: string | null;
          status: string;
          subject_id: string;
          updated_at: string;
          weight_seen: number | null;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          checker_id: string;
          created_at?: string;
          flag_count?: number;
          flagged_at?: string | null;
          match_id: string;
          reweighed_at?: string | null;
          status?: string;
          subject_id: string;
          updated_at?: string;
          weight_seen?: number | null;
          withdrawn_at?: string | null;
        };
        Update: {
          checker_id?: string;
          created_at?: string;
          flag_count?: number;
          flagged_at?: string | null;
          match_id?: string;
          reweighed_at?: string | null;
          status?: string;
          subject_id?: string;
          updated_at?: string;
          weight_seen?: number | null;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_weight_checks_checker_id_fkey";
            columns: ["checker_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_checks_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_checks_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_weight_checks_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_weight_flags: {
        Row: {
          answer: string | null;
          answer_by: string | null;
          answered_at: string | null;
          closed_at: string | null;
          decide_by: string | null;
          flagger_id: string;
          match_id: string;
          opened_at: string;
          outcome: string | null;
          status: string;
          subject_id: string;
          weight_after: number | null;
          weight_before: number | null;
        };
        ComputedFields: never;
        Insert: {
          answer?: string | null;
          answer_by?: string | null;
          answered_at?: string | null;
          closed_at?: string | null;
          decide_by?: string | null;
          flagger_id: string;
          match_id: string;
          opened_at?: string;
          outcome?: string | null;
          status?: string;
          subject_id: string;
          weight_after?: number | null;
          weight_before?: number | null;
        };
        Update: {
          answer?: string | null;
          answer_by?: string | null;
          answered_at?: string | null;
          closed_at?: string | null;
          decide_by?: string | null;
          flagger_id?: string;
          match_id?: string;
          opened_at?: string;
          outcome?: string | null;
          status?: string;
          subject_id?: string;
          weight_after?: number | null;
          weight_before?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "match_weight_flags_flagger_id_fkey";
            columns: ["flagger_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_flags_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_flags_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "match_weight_flags_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      match_weight_rules: {
        Row: {
          countdown_seconds: number | null;
          created_at: string;
          match_id: string;
          own_weight_only: boolean;
        };
        ComputedFields: never;
        Insert: {
          countdown_seconds?: number | null;
          created_at?: string;
          match_id: string;
          own_weight_only: boolean;
        };
        Update: {
          countdown_seconds?: number | null;
          created_at?: string;
          match_id?: string;
          own_weight_only?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "match_weight_rules_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_rules_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      match_weight_trace: {
        Row: {
          after_ready: boolean;
          athlete_id: string;
          created_at: string;
          delta_lbs: number | null;
          id: number;
          match_id: string;
          match_weight: number;
          profile_weight: number | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          after_ready?: boolean;
          athlete_id: string;
          created_at?: string;
          delta_lbs?: number | null;
          id?: never;
          match_id: string;
          match_weight: number;
          profile_weight?: number | null;
          source: string;
        };
        Update: {
          after_ready?: boolean;
          athlete_id?: string;
          created_at?: string;
          delta_lbs?: number | null;
          id?: never;
          match_id?: string;
          match_weight?: number;
          profile_weight?: number | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_weight_trace_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_trace_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_weight_trace_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      matches: {
        Row: {
          cancel_reason: string | null;
          challenge_id: string | null;
          completed_at: string | null;
          created_at: string;
          dispute_admin_notes: string | null;
          dispute_reason: string | null;
          dispute_resolution: string | null;
          dispute_resolved_at: string | null;
          duration_seconds: number;
          ended_at: string | null;
          final_elapsed_s: number | null;
          gym_id: string | null;
          id: string;
          initiated_by_athlete_id: string | null;
          match_type: Database["public"]["Enums"]["match_type_enum"];
          paused_at: string | null;
          rating_seq: number | null;
          requires_timekeeper: boolean;
          result: Database["public"]["Enums"]["match_result_enum"] | null;
          result_edit_count: number;
          result_edited_at: string | null;
          result_recorded_by_admin: boolean;
          session_id: string | null;
          started_at: string | null;
          status: string;
          timekeeper_deadline_at: string | null;
          timekeeper_id: string | null;
          tk_weight_check_required: boolean;
          total_paused_duration: number;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          challenge_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          dispute_admin_notes?: string | null;
          dispute_reason?: string | null;
          dispute_resolution?: string | null;
          dispute_resolved_at?: string | null;
          duration_seconds?: number;
          ended_at?: string | null;
          final_elapsed_s?: number | null;
          gym_id?: string | null;
          id?: string;
          initiated_by_athlete_id?: string | null;
          match_type: Database["public"]["Enums"]["match_type_enum"];
          paused_at?: string | null;
          rating_seq?: number | null;
          requires_timekeeper?: boolean;
          result?: Database["public"]["Enums"]["match_result_enum"] | null;
          result_edit_count?: number;
          result_edited_at?: string | null;
          result_recorded_by_admin?: boolean;
          session_id?: string | null;
          started_at?: string | null;
          status?: string;
          timekeeper_deadline_at?: string | null;
          timekeeper_id?: string | null;
          tk_weight_check_required?: boolean;
          total_paused_duration?: number;
        };
        Update: {
          cancel_reason?: string | null;
          challenge_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          dispute_admin_notes?: string | null;
          dispute_reason?: string | null;
          dispute_resolution?: string | null;
          dispute_resolved_at?: string | null;
          duration_seconds?: number;
          ended_at?: string | null;
          final_elapsed_s?: number | null;
          gym_id?: string | null;
          id?: string;
          initiated_by_athlete_id?: string | null;
          match_type?: Database["public"]["Enums"]["match_type_enum"];
          paused_at?: string | null;
          rating_seq?: number | null;
          requires_timekeeper?: boolean;
          result?: Database["public"]["Enums"]["match_result_enum"] | null;
          result_edit_count?: number;
          result_edited_at?: string | null;
          result_recorded_by_admin?: boolean;
          session_id?: string | null;
          started_at?: string | null;
          status?: string;
          timekeeper_deadline_at?: string | null;
          timekeeper_id?: string | null;
          tk_weight_check_required?: boolean;
          total_paused_duration?: number;
        };
        Relationships: [
          {
            foreignKeyName: "fk_matches_challenge";
            columns: ["challenge_id"];
            isOneToOne: true;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_matches_gym";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_matches_initiator";
            columns: ["initiated_by_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_timekeeper_id_fkey";
            columns: ["timekeeper_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string | null;
          conversation_id: string;
          created_at: string;
          id: string;
          image_url: string | null;
          message_type: Database["public"]["Enums"]["message_type_enum"];
          sender_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          conversation_id: string;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          message_type?: Database["public"]["Enums"]["message_type_enum"];
          sender_id?: string | null;
        };
        Update: {
          body?: string | null;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          message_type?: Database["public"]["Enums"]["message_type_enum"];
          sender_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "fk_messages_conversation";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_messages_sender";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      multi_angle_rollout: {
        Row: {
          disabled_at: string | null;
          enabled_at: string | null;
          id: boolean;
        };
        ComputedFields: never;
        Insert: {
          disabled_at?: string | null;
          enabled_at?: string | null;
          id?: boolean;
        };
        Update: {
          disabled_at?: string | null;
          enabled_at?: string | null;
          id?: boolean;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          athlete_id: string;
          enable_challenges: boolean;
          enable_chat: boolean;
          enable_friend_requests: boolean;
          enable_friends: boolean;
          enable_matches: boolean;
          enable_timekeeper_first_look: boolean;
          enable_upload_reminders: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          enable_challenges?: boolean;
          enable_chat?: boolean;
          enable_friend_requests?: boolean;
          enable_friends?: boolean;
          enable_matches?: boolean;
          enable_timekeeper_first_look?: boolean;
          enable_upload_reminders?: boolean;
          updated_at?: string;
        };
        Update: {
          athlete_id?: string;
          enable_challenges?: boolean;
          enable_chat?: boolean;
          enable_friend_requests?: boolean;
          enable_friends?: boolean;
          enable_matches?: boolean;
          enable_timekeeper_first_look?: boolean;
          enable_upload_reminders?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: true;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      ops_rerender_runs: {
        Row: {
          armed_total: number;
          batch: number;
          ended_at: string | null;
          id: string;
          last_result: Json | null;
          last_tick_at: string | null;
          rendered_before: string;
          started_at: string;
          status: string;
          ticks: number;
        };
        ComputedFields: never;
        Insert: {
          armed_total?: number;
          batch: number;
          ended_at?: string | null;
          id?: string;
          last_result?: Json | null;
          last_tick_at?: string | null;
          rendered_before: string;
          started_at?: string;
          status?: string;
          ticks?: number;
        };
        Update: {
          armed_total?: number;
          batch?: number;
          ended_at?: string | null;
          id?: string;
          last_result?: Json | null;
          last_tick_at?: string | null;
          rendered_before?: string;
          started_at?: string;
          status?: string;
          ticks?: number;
        };
        Relationships: [];
      };
      playback_backfill_jobs: {
        Row: {
          attempts: number;
          claimed_at: string | null;
          completed_at: string | null;
          created_at: string;
          finished_at: string | null;
          last_error: string | null;
          profile: string;
          requested_at: string | null;
          updated_at: string;
          video_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          claimed_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          finished_at?: string | null;
          last_error?: string | null;
          profile: string;
          requested_at?: string | null;
          updated_at?: string;
          video_id: string;
        };
        Update: {
          attempts?: number;
          claimed_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          finished_at?: string | null;
          last_error?: string | null;
          profile?: string;
          requested_at?: string | null;
          updated_at?: string;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "playback_backfill_jobs_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: true;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      playback_url_cache: {
        Row: {
          created_at: string;
          expires_at: string;
          object_key: string;
          signed_url: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          object_key: string;
          signed_url: string;
          window_start: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          object_key?: string;
          signed_url?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          athlete_id: string;
          created_at: string;
          device_label: string | null;
          id: string;
          last_used_at: string;
          platform: string;
          timezone: string | null;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          device_label?: string | null;
          id?: string;
          last_used_at?: string;
          platform: string;
          timezone?: string | null;
          token: string;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          device_label?: string | null;
          id?: string;
          last_used_at?: string;
          platform?: string;
          timezone?: string | null;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      rating_system: {
        Row: {
          activated_at: string | null;
          id: number;
          last_replay_at: string | null;
          last_replay_matches: number | null;
          last_replay_reason: string | null;
          model: string;
          params: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          id?: number;
          last_replay_at?: string | null;
          last_replay_matches?: number | null;
          last_replay_reason?: string | null;
          model: string;
          params: NonNullable<Json>;
        };
        Update: {
          activated_at?: string | null;
          id?: number;
          last_replay_at?: string | null;
          last_replay_matches?: number | null;
          last_replay_reason?: string | null;
          model?: string;
          params?: NonNullable<Json>;
        };
        Relationships: [];
      };
      server_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "server_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      session_participants: {
        Row: {
          athlete_id: string;
          checked_in_at: string;
          checked_out_at: string | null;
          current_match_id: string | null;
          id: string;
          session_id: string;
          status: string;
          weight_confirmed: number | null;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          checked_in_at?: string;
          checked_out_at?: string | null;
          current_match_id?: string | null;
          id?: string;
          session_id: string;
          status?: string;
          weight_confirmed?: number | null;
        };
        Update: {
          athlete_id?: string;
          checked_in_at?: string;
          checked_out_at?: string | null;
          current_match_id?: string | null;
          id?: string;
          session_id?: string;
          status?: string;
          weight_confirmed?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "session_participants_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_participants_current_match_id_fkey";
            columns: ["current_match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_participants_current_match_id_fkey";
            columns: ["current_match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "session_participants_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_rsvps: {
        Row: {
          athlete_id: string;
          created_at: string;
          id: string;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          id?: string;
          session_id: string;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          id?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_rsvps_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_rsvps_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_templates: {
        Row: {
          created_at: string;
          created_by: string;
          day_of_week: number | null;
          duration_minutes: number;
          gym_id: string;
          id: string;
          is_active: boolean;
          max_participants: number | null;
          notes: string | null;
          start_time: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          day_of_week?: number | null;
          duration_minutes?: number;
          gym_id: string;
          id?: string;
          is_active?: boolean;
          max_participants?: number | null;
          notes?: string | null;
          start_time?: string | null;
          title?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          day_of_week?: number | null;
          duration_minutes?: number;
          gym_id?: string;
          id?: string;
          is_active?: boolean;
          max_participants?: number | null;
          notes?: string | null;
          start_time?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_templates_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          created_at: string;
          created_by: string;
          gym_id: string;
          id: string;
          max_participants: number | null;
          notes: string | null;
          scheduled_end: string;
          scheduled_start: string;
          status: string;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          gym_id: string;
          id?: string;
          max_participants?: number | null;
          notes?: string | null;
          scheduled_end: string;
          scheduled_start: string;
          status?: string;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          gym_id?: string;
          id?: string;
          max_participants?: number | null;
          notes?: string | null;
          scheduled_end?: string;
          scheduled_start?: string;
          status?: string;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fk_sessions_created_by";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_sessions_gym";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      social_notifications: {
        Row: {
          challenge_id: string | null;
          created_at: string;
          gym_id: string | null;
          id: number;
          invite_id: string | null;
          kind: string;
          match_id: string | null;
          reason: string | null;
          recipient_athlete_id: string;
          subject_athlete_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string | null;
          created_at?: string;
          gym_id?: string | null;
          id?: never;
          invite_id?: string | null;
          kind: string;
          match_id?: string | null;
          reason?: string | null;
          recipient_athlete_id: string;
          subject_athlete_id: string;
        };
        Update: {
          challenge_id?: string | null;
          created_at?: string;
          gym_id?: string | null;
          id?: never;
          invite_id?: string | null;
          kind?: string;
          match_id?: string | null;
          reason?: string | null;
          recipient_athlete_id?: string;
          subject_athlete_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_notifications_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_notifications_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_notifications_invite_id_fkey";
            columns: ["invite_id"];
            isOneToOne: false;
            referencedRelation: "invites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_notifications_recipient_athlete_id_fkey";
            columns: ["recipient_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_notifications_subject_athlete_id_fkey";
            columns: ["subject_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      storage_orphan_sweep_runs: {
        Row: {
          bucket_id: string;
          candidates: number;
          claimed_at: string;
          error: string | null;
          finished_at: string | null;
          id: number;
          removed: number | null;
        };
        ComputedFields: never;
        Insert: {
          bucket_id: string;
          candidates: number;
          claimed_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: never;
          removed?: number | null;
        };
        Update: {
          bucket_id?: string;
          candidates?: number;
          claimed_at?: string;
          error?: string | null;
          finished_at?: string | null;
          id?: never;
          removed?: number | null;
        };
        Relationships: [];
      };
      submission_types: {
        Row: {
          category: string;
          code: string;
          display_name: string;
          id: string;
          sort_order: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          code: string;
          display_name: string;
          id?: string;
          sort_order?: number;
          status?: string;
        };
        Update: {
          category?: string;
          code?: string;
          display_name?: string;
          id?: string;
          sort_order?: number;
          status?: string;
        };
        Relationships: [];
      };
      submissions: {
        Row: {
          created_at: string;
          finish_time_seconds: number;
          id: string;
          loser_id: string;
          match_id: string;
          submission_type_id: string;
          winner_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          finish_time_seconds: number;
          id?: string;
          loser_id: string;
          match_id: string;
          submission_type_id: string;
          winner_id: string;
        };
        Update: {
          created_at?: string;
          finish_time_seconds?: number;
          id?: string;
          loser_id?: string;
          match_id?: string;
          submission_type_id?: string;
          winner_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fk_submissions_loser";
            columns: ["loser_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_submissions_match";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_submissions_match";
            columns: ["match_id"];
            isOneToOne: true;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "fk_submissions_type";
            columns: ["submission_type_id"];
            isOneToOne: false;
            referencedRelation: "submission_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_submissions_winner";
            columns: ["winner_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      technique_tags: {
        Row: {
          analysis_id: string | null;
          athlete_id: string | null;
          category: string;
          confidence: number | null;
          constraints: Json | null;
          created_at: string;
          id: string;
          source: string;
          submission_type_id: string | null;
          technique_name: string;
          timestamp_end: number | null;
          timestamp_start: number;
          video_id: string;
        };
        ComputedFields: never;
        Insert: {
          analysis_id?: string | null;
          athlete_id?: string | null;
          category?: string;
          confidence?: number | null;
          constraints?: Json | null;
          created_at?: string;
          id?: string;
          source?: string;
          submission_type_id?: string | null;
          technique_name: string;
          timestamp_end?: number | null;
          timestamp_start: number;
          video_id: string;
        };
        Update: {
          analysis_id?: string | null;
          athlete_id?: string | null;
          category?: string;
          confidence?: number | null;
          constraints?: Json | null;
          created_at?: string;
          id?: string;
          source?: string;
          submission_type_id?: string | null;
          technique_name?: string;
          timestamp_end?: number | null;
          timestamp_start?: number;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "technique_tags_analysis_id_fkey";
            columns: ["analysis_id"];
            isOneToOne: false;
            referencedRelation: "video_analyses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "technique_tags_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "technique_tags_submission_type_id_fkey";
            columns: ["submission_type_id"];
            isOneToOne: false;
            referencedRelation: "submission_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "technique_tags_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      tk_rpc_throttle: {
        Row: {
          athlete_id: string;
          created_at: string;
          kind: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          kind: string;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tk_rpc_throttle_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      upload_reminder_config: {
        Row: {
          applied_at: string;
          cutoff_override: string | null;
          default_tz: string;
          id: boolean;
          live_match_lookback_min: number;
          max_ambiguous: number;
          max_per_angle: number;
          max_per_person_per_day: number;
          min_gap_per_person_min: number;
          quiet_end: string | null;
          quiet_start: string | null;
          slots: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string;
          cutoff_override?: string | null;
          default_tz?: string;
          id?: boolean;
          live_match_lookback_min?: number;
          max_ambiguous?: number;
          max_per_angle?: number;
          max_per_person_per_day?: number;
          min_gap_per_person_min?: number;
          quiet_end?: string | null;
          quiet_start?: string | null;
          slots?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          applied_at?: string;
          cutoff_override?: string | null;
          default_tz?: string;
          id?: boolean;
          live_match_lookback_min?: number;
          max_ambiguous?: number;
          max_per_angle?: number;
          max_per_person_per_day?: number;
          min_gap_per_person_min?: number;
          quiet_end?: string | null;
          quiet_start?: string | null;
          slots?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      upload_reminder_pushes: {
        Row: {
          created_at: string;
          id: string;
          is_last: boolean;
          kind: string;
          match_ids: string[];
          match_label: string | null;
          opponent_name: string | null;
          primary_match_id: string;
          progress_pct: number | null;
          recipient_id: string;
          recipient_role: string;
          slot_key: string;
          variant: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_last?: boolean;
          kind?: string;
          match_ids: string[];
          match_label?: string | null;
          opponent_name?: string | null;
          primary_match_id: string;
          progress_pct?: number | null;
          recipient_id: string;
          recipient_role: string;
          slot_key: string;
          variant: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_last?: boolean;
          kind?: string;
          match_ids?: string[];
          match_label?: string | null;
          opponent_name?: string | null;
          primary_match_id?: string;
          progress_pct?: number | null;
          recipient_id?: string;
          recipient_role?: string;
          slot_key?: string;
          variant?: string;
        };
        Relationships: [
          {
            foreignKeyName: "upload_reminder_pushes_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      video_analyses: {
        Row: {
          analysis_tier: string;
          athlete_stills: Json | null;
          biomechanical_timeline: Json | null;
          completed_at: string | null;
          cost_cents: number | null;
          created_at: string;
          dedup_dropped_count: number | null;
          id: string;
          match_detected: boolean | null;
          merge_strategy: string | null;
          model_used: string;
          no_match_reason: string | null;
          positions: Json | null;
          recommendations: Json | null;
          scoring_moments: Json | null;
          source_chunk_count: number | null;
          status: string;
          summary: string | null;
          tokens_used: number | null;
          video_id: string;
        };
        ComputedFields: never;
        Insert: {
          analysis_tier?: string;
          athlete_stills?: Json | null;
          biomechanical_timeline?: Json | null;
          completed_at?: string | null;
          cost_cents?: number | null;
          created_at?: string;
          dedup_dropped_count?: number | null;
          id?: string;
          match_detected?: boolean | null;
          merge_strategy?: string | null;
          model_used: string;
          no_match_reason?: string | null;
          positions?: Json | null;
          recommendations?: Json | null;
          scoring_moments?: Json | null;
          source_chunk_count?: number | null;
          status?: string;
          summary?: string | null;
          tokens_used?: number | null;
          video_id: string;
        };
        Update: {
          analysis_tier?: string;
          athlete_stills?: Json | null;
          biomechanical_timeline?: Json | null;
          completed_at?: string | null;
          cost_cents?: number | null;
          created_at?: string;
          dedup_dropped_count?: number | null;
          id?: string;
          match_detected?: boolean | null;
          merge_strategy?: string | null;
          model_used?: string;
          no_match_reason?: string | null;
          positions?: Json | null;
          recommendations?: Json | null;
          scoring_moments?: Json | null;
          source_chunk_count?: number | null;
          status?: string;
          summary?: string | null;
          tokens_used?: number | null;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_analyses_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      video_chunk_analyses: {
        Row: {
          analysis_tier: string;
          athlete_stills: Json | null;
          biomechanical_timeline: Json | null;
          chunk_id: string;
          completed_at: string | null;
          cost_cents: number | null;
          created_at: string;
          error_message: string | null;
          id: string;
          key_frames: Json | null;
          match_detected: boolean | null;
          model_used: string;
          no_match_reason: string | null;
          positions: Json | null;
          recommendations: Json | null;
          scoring_moments: Json | null;
          status: string;
          summary: string | null;
          technique_tags: Json | null;
          terminal_state: Json | null;
          tokens_used: number | null;
        };
        ComputedFields: never;
        Insert: {
          analysis_tier?: string;
          athlete_stills?: Json | null;
          biomechanical_timeline?: Json | null;
          chunk_id: string;
          completed_at?: string | null;
          cost_cents?: number | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          key_frames?: Json | null;
          match_detected?: boolean | null;
          model_used: string;
          no_match_reason?: string | null;
          positions?: Json | null;
          recommendations?: Json | null;
          scoring_moments?: Json | null;
          status?: string;
          summary?: string | null;
          technique_tags?: Json | null;
          terminal_state?: Json | null;
          tokens_used?: number | null;
        };
        Update: {
          analysis_tier?: string;
          athlete_stills?: Json | null;
          biomechanical_timeline?: Json | null;
          chunk_id?: string;
          completed_at?: string | null;
          cost_cents?: number | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          key_frames?: Json | null;
          match_detected?: boolean | null;
          model_used?: string;
          no_match_reason?: string | null;
          positions?: Json | null;
          recommendations?: Json | null;
          scoring_moments?: Json | null;
          status?: string;
          summary?: string | null;
          technique_tags?: Json | null;
          terminal_state?: Json | null;
          tokens_used?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_chunk_analyses_chunk_id_fkey";
            columns: ["chunk_id"];
            isOneToOne: false;
            referencedRelation: "video_chunks";
            referencedColumns: ["id"];
          },
        ];
      };
      video_chunks: {
        Row: {
          chunks_completed_at: string | null;
          created_at: string;
          duration_seconds: number | null;
          end_s: number;
          error_message: string | null;
          file_size_bytes: number | null;
          id: string;
          idx: number;
          redispatch_count: number;
          retry_count: number;
          start_s: number;
          status: string;
          storage_path: string;
          updated_at: string;
          video_id: string;
        };
        ComputedFields: never;
        Insert: {
          chunks_completed_at?: string | null;
          created_at?: string;
          duration_seconds?: never;
          end_s: number;
          error_message?: string | null;
          file_size_bytes?: number | null;
          id?: string;
          idx: number;
          redispatch_count?: number;
          retry_count?: number;
          start_s: number;
          status?: string;
          storage_path: string;
          updated_at?: string;
          video_id: string;
        };
        Update: {
          chunks_completed_at?: string | null;
          created_at?: string;
          duration_seconds?: never;
          end_s?: number;
          error_message?: string | null;
          file_size_bytes?: number | null;
          id?: string;
          idx?: number;
          redispatch_count?: number;
          retry_count?: number;
          start_s?: number;
          status?: string;
          storage_path?: string;
          updated_at?: string;
          video_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_chunks_video_id_fkey";
            columns: ["video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_feedback: {
        Row: {
          ai_latency_ms: number | null;
          ai_model: string | null;
          ai_output: Json | null;
          ai_prompt_version: string | null;
          athlete_id: string;
          change_summary: string | null;
          chips: string[];
          created_at: string;
          free_text: string | null;
          highlight_id: string;
          id: string;
          identity_side: string | null;
          match_video_id: string;
          new_segments: Json | null;
          outcome: string;
          outcome_detail: string | null;
          rating: number | null;
          regenerate: boolean;
          result_render_total: number | null;
          segments_snapshot: Json | null;
          updated_at: string;
          version: number | null;
          version_identity_side: string | null;
        };
        ComputedFields: never;
        Insert: {
          ai_latency_ms?: number | null;
          ai_model?: string | null;
          ai_output?: Json | null;
          ai_prompt_version?: string | null;
          athlete_id: string;
          change_summary?: string | null;
          chips?: string[];
          created_at?: string;
          free_text?: string | null;
          highlight_id: string;
          id?: string;
          identity_side?: string | null;
          match_video_id: string;
          new_segments?: Json | null;
          outcome: string;
          outcome_detail?: string | null;
          rating?: number | null;
          regenerate?: boolean;
          result_render_total?: number | null;
          segments_snapshot?: Json | null;
          updated_at?: string;
          version?: number | null;
          version_identity_side?: string | null;
        };
        Update: {
          ai_latency_ms?: number | null;
          ai_model?: string | null;
          ai_output?: Json | null;
          ai_prompt_version?: string | null;
          athlete_id?: string;
          change_summary?: string | null;
          chips?: string[];
          created_at?: string;
          free_text?: string | null;
          highlight_id?: string;
          id?: string;
          identity_side?: string | null;
          match_video_id?: string;
          new_segments?: Json | null;
          outcome?: string;
          outcome_detail?: string | null;
          rating?: number | null;
          regenerate?: boolean;
          result_render_total?: number | null;
          segments_snapshot?: Json | null;
          updated_at?: string;
          version?: number | null;
          version_identity_side?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_feedback_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_feedback_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_feedback_match_video_id_fkey";
            columns: ["match_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_identity: {
        Row: {
          highlight_id: string;
          identity_disputed_at: string | null;
          identity_side: string;
          live_identity_side: string | null;
          updated_at: string;
          _highlight_rebuild_identity_view: {
            highlight_id: string;
            identity_disputed_at: string | null;
            identity_side: string;
            live_identity_side: string | null;
            updated_at: string;
          } | null;
        };
        ComputedFields: "_highlight_rebuild_identity_view";
        Insert: {
          highlight_id: string;
          identity_disputed_at?: string | null;
          identity_side?: string;
          live_identity_side?: string | null;
          updated_at?: string;
        };
        Update: {
          highlight_id?: string;
          identity_disputed_at?: string | null;
          identity_side?: string;
          live_identity_side?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_identity_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: true;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_ops: {
        Row: {
          highlight_id: string;
          last_error: string | null;
          last_error_at: string | null;
          skip_detail: string | null;
          skip_reason: string | null;
          skipped_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          highlight_id: string;
          last_error?: string | null;
          last_error_at?: string | null;
          skip_detail?: string | null;
          skip_reason?: string | null;
          skipped_at?: string | null;
          updated_at?: string;
        };
        Update: {
          highlight_id?: string;
          last_error?: string | null;
          last_error_at?: string | null;
          skip_detail?: string | null;
          skip_reason?: string | null;
          skipped_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_ops_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: true;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_plans: {
        Row: {
          claimed_at: string | null;
          created_at: string;
          error_message: string | null;
          id: string;
          invalid_moment_count: number;
          latency_ms: number | null;
          match_video_id: string;
          model: string | null;
          pending_since: string | null;
          plan_attempts: number;
          plan_total: number;
          prompt_version: string | null;
          redispatch_count: number;
          redispatched_at: string | null;
          result: Json | null;
          selection: Json | null;
          source_duration_s: number | null;
          source_storage_path: string | null;
          status: string;
          updated_at: string;
          usage: Json | null;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          invalid_moment_count?: number;
          latency_ms?: number | null;
          match_video_id: string;
          model?: string | null;
          pending_since?: string | null;
          plan_attempts?: number;
          plan_total?: number;
          prompt_version?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          result?: Json | null;
          selection?: Json | null;
          source_duration_s?: number | null;
          source_storage_path?: string | null;
          status?: string;
          updated_at?: string;
          usage?: Json | null;
        };
        Update: {
          claimed_at?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          invalid_moment_count?: number;
          latency_ms?: number | null;
          match_video_id?: string;
          model?: string | null;
          pending_since?: string | null;
          plan_attempts?: number;
          plan_total?: number;
          prompt_version?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          result?: Json | null;
          selection?: Json | null;
          source_duration_s?: number | null;
          source_storage_path?: string | null;
          status?: string;
          updated_at?: string;
          usage?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_plans_match_video_id_fkey";
            columns: ["match_video_id"];
            isOneToOne: true;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_ready_notifications: {
        Row: {
          athlete_id: string;
          created_at: string;
          highlight_id: string;
          id: string;
          match_id: string;
          origin: string;
          push_suppressed: boolean;
          seen_at: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          highlight_id: string;
          id?: string;
          match_id: string;
          origin: string;
          push_suppressed?: boolean;
          seen_at?: string | null;
          version: number;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          highlight_id?: string;
          id?: string;
          match_id?: string;
          origin?: string;
          push_suppressed?: boolean;
          seen_at?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_ready_notifications_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_ready_notifications_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_ready_notifications_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_ready_notifications_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
        ];
      };
      video_highlight_share_events: {
        Row: {
          athlete_id: string;
          created_at: string;
          detail: NonNullable<Json>;
          highlight_id: string;
          id: number;
          step: string;
          version: number | null;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          created_at?: string;
          detail?: NonNullable<Json>;
          highlight_id: string;
          id?: never;
          step: string;
          version?: number | null;
        };
        Update: {
          athlete_id?: string;
          created_at?: string;
          detail?: NonNullable<Json>;
          highlight_id?: string;
          id?: never;
          step?: string;
          version?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_share_events_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_share_events_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlight_views: {
        Row: {
          highlight_id: string;
          seen_at: string;
          version: number;
          viewer_athlete_id: string;
        };
        ComputedFields: never;
        Insert: {
          highlight_id: string;
          seen_at?: string;
          version: number;
          viewer_athlete_id: string;
        };
        Update: {
          highlight_id?: string;
          seen_at?: string;
          version?: number;
          viewer_athlete_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlight_views_highlight_id_fkey";
            columns: ["highlight_id"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlight_views_viewer_athlete_id_fkey";
            columns: ["viewer_athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      video_highlights: {
        Row: {
          athlete_id: string;
          audio_bed_video_id: string | null;
          audio_mode: string;
          claimed_at: string | null;
          created_at: string;
          duration_s: number | null;
          error_message: string | null;
          first_live_at: string | null;
          id: string;
          late_angle_renders: number;
          live_context_at: string | null;
          live_duration_s: number | null;
          live_poster_path: string | null;
          live_ready_at: string | null;
          live_render_total: number | null;
          live_rendered_at: string | null;
          live_segments: Json | null;
          live_storage_path: string | null;
          match_id: string | null;
          match_video_id: string;
          ops_renders: number;
          origin: string;
          pending_since: string | null;
          poster_path: string | null;
          redispatch_count: number;
          redispatched_at: string | null;
          render_attempts: number;
          render_total: number;
          result_rerenders: number;
          scope: string;
          segments: NonNullable<Json>;
          source_video_ids: string[] | null;
          status: string;
          storage_path: string | null;
          superseded_at: string | null;
          superseded_by: string | null;
          updated_at: string;
          _highlight_rebuild_view: {
            athlete_id: string;
            audio_bed_video_id: string | null;
            audio_mode: string;
            claimed_at: string | null;
            created_at: string;
            duration_s: number | null;
            error_message: string | null;
            first_live_at: string | null;
            id: string;
            late_angle_renders: number;
            live_context_at: string | null;
            live_duration_s: number | null;
            live_poster_path: string | null;
            live_ready_at: string | null;
            live_render_total: number | null;
            live_rendered_at: string | null;
            live_segments: Json | null;
            live_storage_path: string | null;
            match_id: string | null;
            match_video_id: string;
            ops_renders: number;
            origin: string;
            pending_since: string | null;
            poster_path: string | null;
            redispatch_count: number;
            redispatched_at: string | null;
            render_attempts: number;
            render_total: number;
            result_rerenders: number;
            scope: string;
            segments: NonNullable<Json>;
            source_video_ids: string[] | null;
            status: string;
            storage_path: string | null;
            superseded_at: string | null;
            superseded_by: string | null;
            updated_at: string;
          } | null;
          _highlight_result_stale: boolean | null;
        };
        ComputedFields: "_highlight_rebuild_view" | "_highlight_result_stale";
        Insert: {
          athlete_id: string;
          audio_bed_video_id?: string | null;
          audio_mode?: string;
          claimed_at?: string | null;
          created_at?: string;
          duration_s?: number | null;
          error_message?: string | null;
          first_live_at?: string | null;
          id?: string;
          late_angle_renders?: number;
          live_context_at?: string | null;
          live_duration_s?: number | null;
          live_poster_path?: string | null;
          live_ready_at?: string | null;
          live_render_total?: number | null;
          live_rendered_at?: string | null;
          live_segments?: Json | null;
          live_storage_path?: string | null;
          match_id?: string | null;
          match_video_id: string;
          ops_renders?: number;
          origin?: string;
          pending_since?: string | null;
          poster_path?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          render_attempts?: number;
          render_total?: number;
          result_rerenders?: number;
          scope?: string;
          segments: NonNullable<Json>;
          source_video_ids?: string[] | null;
          status?: string;
          storage_path?: string | null;
          superseded_at?: string | null;
          superseded_by?: string | null;
          updated_at?: string;
        };
        Update: {
          athlete_id?: string;
          audio_bed_video_id?: string | null;
          audio_mode?: string;
          claimed_at?: string | null;
          created_at?: string;
          duration_s?: number | null;
          error_message?: string | null;
          first_live_at?: string | null;
          id?: string;
          late_angle_renders?: number;
          live_context_at?: string | null;
          live_duration_s?: number | null;
          live_poster_path?: string | null;
          live_ready_at?: string | null;
          live_render_total?: number | null;
          live_rendered_at?: string | null;
          live_segments?: Json | null;
          live_storage_path?: string | null;
          match_id?: string | null;
          match_video_id?: string;
          ops_renders?: number;
          origin?: string;
          pending_since?: string | null;
          poster_path?: string | null;
          redispatch_count?: number;
          redispatched_at?: string | null;
          render_attempts?: number;
          render_total?: number;
          result_rerenders?: number;
          scope?: string;
          segments?: NonNullable<Json>;
          source_video_ids?: string[] | null;
          status?: string;
          storage_path?: string | null;
          superseded_at?: string | null;
          superseded_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_highlights_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlights_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlights_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "tk_metrics_funnel";
            referencedColumns: ["match_id"];
          },
          {
            foreignKeyName: "video_highlights_match_video_id_fkey";
            columns: ["match_video_id"];
            isOneToOne: false;
            referencedRelation: "match_videos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_highlights_superseded_by_fkey";
            columns: ["superseded_by"];
            isOneToOne: false;
            referencedRelation: "video_highlights";
            referencedColumns: ["id"];
          },
        ];
      };
      video_upload_allowlist: {
        Row: {
          added_at: string;
          athlete_id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          athlete_id: string;
          note?: string | null;
        };
        Update: {
          added_at?: string;
          athlete_id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_upload_allowlist_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: true;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      video_upload_events: {
        Row: {
          as_timekeeper: boolean;
          athlete_id: string;
          created_at: string;
          id: string;
          match_id: string | null;
          video_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          as_timekeeper?: boolean;
          athlete_id: string;
          created_at?: string;
          id?: string;
          match_id?: string | null;
          video_id?: string | null;
        };
        Update: {
          as_timekeeper?: boolean;
          athlete_id?: string;
          created_at?: string;
          id?: string;
          match_id?: string | null;
          video_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "video_upload_events_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
        ];
      };
      waiver_acknowledgements: {
        Row: {
          athlete_id: string;
          id: string;
          session_id: string | null;
          signed_at: string;
          waiver_id: string;
        };
        ComputedFields: never;
        Insert: {
          athlete_id: string;
          id?: string;
          session_id?: string | null;
          signed_at?: string;
          waiver_id: string;
        };
        Update: {
          athlete_id?: string;
          id?: string;
          session_id?: string | null;
          signed_at?: string;
          waiver_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waiver_acknowledgements_athlete_id_fkey";
            columns: ["athlete_id"];
            isOneToOne: false;
            referencedRelation: "athletes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waiver_acknowledgements_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waiver_acknowledgements_waiver_id_fkey";
            columns: ["waiver_id"];
            isOneToOne: false;
            referencedRelation: "waivers";
            referencedColumns: ["id"];
          },
        ];
      };
      waivers: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          is_active: boolean;
          scope: string;
          slug: string;
          title: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          scope?: string;
          slug: string;
          title: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          scope?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      tk_metrics_funnel: {
        Row: {
          both_ready: boolean | null;
          clock_started: boolean | null;
          created_at: string;
          faceoff_opened: boolean | null;
          film_athlete_angle: boolean | null;
          film_timekeeper_angle: boolean | null;
          first_or_repeat: string | null;
          match_id: string;
          mode: string | null;
          reel_ready: boolean | null;
          reel_shared: boolean | null;
          result_recorded: boolean | null;
          tk_found: boolean | null;
          tk_not_found: boolean | null;
          winner_reel_shared_24h: boolean | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      tk_metrics_guardrails: {
        Row: {
          day: string | null;
          denominator: number | null;
          dimension: string | null;
          metric: string | null;
          mode: string | null;
          numerator: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      _ai_labels_visible: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      _annotate_key_moments_clarity: {
        Args: { p_clarity: Json; p_key_moments: Json };
        Returns: Json;
      };
      _arena_band_id: { Args: { p_edge_m: number }; Returns: string };
      _arena_ranges: { Args: Record<PropertyKey, never>; Returns: Json };
      _arena_ranges_defaults: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      _arm_highlight_plan: {
        Args: { p_match_video_id: string; p_storage_path: string };
        Returns: string;
      };
      _arm_highlight_render: {
        Args: {
          p_athlete_id: string;
          p_match_video_id: string;
          p_only_if_absent_or_invalidated: boolean;
          p_origin: string;
          p_segments: Json;
        };
        Returns: string;
      };
      _arm_match_highlight_plan: {
        Args: { p_match_id: string; p_reason: string };
        Returns: string;
      };
      _arm_match_highlight_render: {
        Args: {
          p_athlete_id: string;
          p_audio_bed?: string;
          p_late_angle: boolean;
          p_match_id: string;
          p_now?: string;
          p_ops?: boolean;
          p_primary_id: string;
          p_segments: Json;
          p_source_ids: string[];
        };
        Returns: Json;
      };
      _arm_match_highlight_result_rerender: {
        Args: {
          p_athlete_id: string;
          p_audio_bed?: string;
          p_match_id: string;
          p_primary_id: string;
          p_segments: Json;
          p_source_ids: string[];
        };
        Returns: Json;
      };
      _arm_rebuild_render: {
        Args: { p_prep: Json; p_primary_id: string; p_rebuild_id: string };
        Returns: string;
      };
      _athlete_busy: {
        Args: { p_athlete: string; p_except_challenge: string };
        Returns: boolean;
      };
      _athlete_card: { Args: { p_athlete: string }; Returns: Json };
      _athlete_name_short: { Args: { p_athlete_id: string }; Returns: string };
      _attribute_invitee: {
        Args: {
          p_first_touch_at: string;
          p_gateway: string;
          p_invite_id: string;
          p_me: string;
          p_platform: string;
          p_quiet_same_invite?: boolean;
        };
        Returns: string;
      };
      _backfill_sso_profile_photos: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _can_read_match_media_object: {
        Args: { p_name: string };
        Returns: boolean;
      };
      _can_read_match_media_object_as_former_timekeeper: {
        Args: { p_name: string };
        Returns: boolean;
      };
      _can_read_public_winner_reel_object: {
        Args: { p_name: string };
        Returns: boolean;
      };
      _cancel_match_highlight_plans: {
        Args: { p_match_id: string };
        Returns: number;
      };
      _chunk_analyze_dispatch_timeout_ms: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _claim_failure: {
        Args: {
          p_code: string;
          p_invite_id: string;
          p_inviter: string;
          p_me: string;
        };
        Returns: Json;
      };
      _claim_success: {
        Args: {
          p_challenge_id: string;
          p_has_reading: boolean;
          p_invite_id: string;
          p_inviter: string;
          p_proximity: Json;
          p_result: string;
        };
        Returns: Json;
      };
      _clear_match_timekeeper: {
        Args: { p_by: string; p_match_id: string; p_tk: string };
        Returns: {
          closed_at: string | null;
          code: string;
          consumed_at: string | null;
          consumed_by: string | null;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          match_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "match_timekeeper_codes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _coarse_distance_m: { Args: { p_d: number }; Returns: number };
      _emit_match_media_event: {
        Args: { p_match_id: string; p_source: string; p_video_id?: string };
        Returns: undefined;
      };
      _enqueue_invite_joined: {
        Args: { p_invitee: string };
        Returns: undefined;
      };
      _ensure_friendship: {
        Args: {
          p_invite_id: string;
          p_source: string;
          p_x: string;
          p_y: string;
        };
        Returns: boolean;
      };
      _ensure_match_primary: {
        Args: { p_allow_reelect?: boolean; p_match_id: string };
        Returns: string;
      };
      _evaluate_match_video_pushes: {
        Args: { p_match_id: string; p_now: string };
        Returns: number;
      };
      _evaluate_proximity: {
        Args: { p_challenge_id: string; p_context: string };
        Returns: Json;
      };
      _fail_stale_pending_highlight: {
        Args: { p_expected_pending_since: string; p_highlight_id: string };
        Returns: boolean;
      };
      _fail_stale_pending_highlight_plan: {
        Args: { p_expected_pending_since: string; p_plan_id: string };
        Returns: boolean;
      };
      _friend_request_accept: {
        Args: { p_me: string; p_request_id: string; p_requester: string };
        Returns: undefined;
      };
      _friend_request_raise_cooldown: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      _friend_request_req: {
        Args: { p_athlete_id: string; p_request_id: string };
        Returns: Json;
      };
      _friend_requests_expire_pair: {
        Args: { p_a: string; p_b: string };
        Returns: undefined;
      };
      _go_live_location_ok: { Args: { p_athlete: string }; Returns: boolean };
      _go_live_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          captured_future_skew: string;
          tag_max_age: string;
        }[];
      };
      _gym_admin_lock: {
        Args: { p_entry_ids: string[]; p_gym_ids: string[] };
        Returns: undefined;
      };
      _gym_brief: { Args: { p_gym_id: string }; Returns: Json };
      _gym_chat_add_members: {
        Args: { p_athlete_ids: string[]; p_gym_id: string };
        Returns: number;
      };
      _gym_clean_name: { Args: { p_name: string }; Returns: string };
      _gym_core_strip: { Args: { p_normalized: string }; Returns: string };
      _gym_fold_text: { Args: { p_text: string }; Returns: string };
      _gym_join_match: {
        Args: { p_city_key: string; p_core_key: string };
        Returns: {
          athlete_count: number;
          gym_id: string;
        }[];
      };
      _gym_label: {
        Args: { p_city: string; p_country: string; p_region: string };
        Returns: string;
      };
      _gym_listed_exact_id: {
        Args: { p_city: string; p_normalized_name: string; p_region: string };
        Returns: string;
      };
      _gym_merge_entry: {
        Args: {
          p_actor_id: string;
          p_entry_id: string;
          p_target_id: string;
          p_via: string;
        };
        Returns: {
          athlete_ids: string[];
          merge_log_id: number;
        }[];
      };
      _gym_name_problem: { Args: { p_name: string }; Returns: string };
      _gym_name_sane: { Args: { p_name: string }; Returns: boolean };
      _gym_new_entry_problem: {
        Args: { p_city_label: string; p_name: string };
        Returns: string;
      };
      _gym_notify_admins: {
        Args: {
          p_actor_id?: string;
          p_creator_id: string;
          p_gym_id: string;
          p_kind: string;
        };
        Returns: number;
      };
      _gym_notify_athletes: {
        Args: {
          p_actor_id?: string;
          p_athlete_ids: string[];
          p_gym_id: string;
          p_kind: string;
        };
        Returns: number;
      };
      _gym_range_cutoff: { Args: { p_range: string }; Returns: string };
      _gym_ref_city: {
        Args: { p_text: string };
        Returns: {
          city_fold: string;
          region: string;
        }[];
      };
      _gym_strip_trailing: {
        Args: { p_suffix: string; p_text: string };
        Returns: string;
      };
      _haversine_m: {
        Args: {
          p_lat1: number;
          p_lat2: number;
          p_lng1: number;
          p_lng2: number;
        };
        Returns: number;
      };
      _highlight_filmed_by: { Args: { p_match_id: string }; Returns: Json };
      _highlight_flag_changed_at: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _highlight_list_item: { Args: { p_highlight_id: string }; Returns: Json };
      _highlight_match_facts: {
        Args: { p_highlight_id: string; p_side: string };
        Returns: Json;
      };
      _highlight_max_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _highlight_plan_max: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _highlight_rebuild_hides: {
        Args: { p_highlight_id: string };
        Returns: boolean;
      };
      _highlight_rebuild_identity_view: {
        Args: {
          p_i: Omit<
            Database["public"]["Tables"]["video_highlight_identity"]["Row"],
            Database["public"]["Tables"]["video_highlight_identity"]["ComputedFields"]
          >;
        };
        Returns: {
          highlight_id: string;
          identity_disputed_at: string | null;
          identity_side: string;
          live_identity_side: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "video_highlight_identity";
          to: "video_highlight_identity";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _highlight_rebuild_shadowed: {
        Args: { p_match_id: string };
        Returns: boolean;
      };
      _highlight_rebuild_view: {
        Args: {
          p_h: Omit<
            Database["public"]["Tables"]["video_highlights"]["Row"],
            Database["public"]["Tables"]["video_highlights"]["ComputedFields"]
          >;
        };
        Returns: {
          athlete_id: string;
          audio_bed_video_id: string | null;
          audio_mode: string;
          claimed_at: string | null;
          created_at: string;
          duration_s: number | null;
          error_message: string | null;
          first_live_at: string | null;
          id: string;
          late_angle_renders: number;
          live_context_at: string | null;
          live_duration_s: number | null;
          live_poster_path: string | null;
          live_ready_at: string | null;
          live_render_total: number | null;
          live_rendered_at: string | null;
          live_segments: Json | null;
          live_storage_path: string | null;
          match_id: string | null;
          match_video_id: string;
          ops_renders: number;
          origin: string;
          pending_since: string | null;
          poster_path: string | null;
          redispatch_count: number;
          redispatched_at: string | null;
          render_attempts: number;
          render_total: number;
          result_rerenders: number;
          scope: string;
          segments: NonNullable<Json>;
          source_video_ids: string[] | null;
          status: string;
          storage_path: string | null;
          superseded_at: string | null;
          superseded_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "video_highlights";
          to: "video_highlights";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _highlight_reel_touched: {
        Args: { p_highlight_id: string };
        Returns: string;
      };
      _highlight_render_max: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _highlight_result_stale: {
        Args: {
          p_h: Omit<
            Database["public"]["Tables"]["video_highlights"]["Row"],
            Database["public"]["Tables"]["video_highlights"]["ComputedFields"]
          >;
        };
        Returns: boolean;
      };
      _highlight_segments_v1_to_v2: {
        Args: {
          p_allowed: string[];
          p_live: Json;
          p_primary: string;
          p_result: Json;
          p_segments: Json;
        };
        Returns: Json;
      };
      _highlight_segments_v2_to_v1: {
        Args: { p_segments: Json };
        Returns: Json;
      };
      _highlight_v2_sources: { Args: { p_video_ids: string[] }; Returns: Json };
      _highlight_visible_reel: {
        Args: {
          p_athlete_id: string;
          p_exclude_id?: string;
          p_match_id: string;
        };
        Returns: string;
      };
      _highlights_service_busy: { Args: { p_now?: string }; Returns: number };
      _invite_booking_block: {
        Args: { p_challenge_id: string };
        Returns: string;
      };
      _invite_booking_match: {
        Args: { p_challenge_id: string };
        Returns: string;
      };
      _invite_code_attempt: {
        Args: { p_athlete: string; p_code?: string; p_success: boolean };
        Returns: number;
      };
      _invite_code_display: { Args: { p_code: string }; Returns: string };
      _invite_code_throttle: { Args: { p_athlete: string }; Returns: number };
      _invite_effective_status: {
        Args: { p_invite_id: string };
        Returns: string;
      };
      _invite_token_hash: { Args: { p_token: string }; Returns: string };
      _invite_url: { Args: { p_token: string }; Returns: string };
      _invite_weekly_matches_used: {
        Args: { p_inviter: string };
        Returns: number;
      };
      _inviter_card: { Args: { p_athlete: string }; Returns: Json };
      _is_blocked_pair: {
        Args: { p_a: string; p_b: string };
        Returns: boolean;
      };
      _issue_timekeeper_code: {
        Args: { p_by: string; p_match_id: string };
        Returns: {
          closed_at: string | null;
          code: string;
          consumed_at: string | null;
          consumed_by: string | null;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          match_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "match_timekeeper_codes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _latest_presence: {
        Args: { p_athlete: string; p_challenge_id: string };
        Returns: {
          accuracy_m: number;
          athlete_id: string;
          captured_at: string;
          challenge_id: string | null;
          context: string;
          id: number;
          invite_id: string | null;
          lat: number | null;
          lng: number | null;
          recorded_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "match_presence_readings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _live_session_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          health_grace: string;
          max_session: string;
          scrub_grace: string;
          scrub_window: string;
          stale_after: string;
        }[];
      };
      _location_event_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          app_version_max: number;
          occurred_future: string;
          occurred_past: string;
          rate_limit: number;
          rate_window: string;
          retention: string;
        }[];
      };
      _lock_athlete_pair: {
        Args: { p_a: string; p_b: string };
        Returns: undefined;
      };
      _log_invite_event: {
        Args: {
          p_actor: string;
          p_detail?: Json;
          p_invite_id: string;
          p_step: string;
        };
        Returns: undefined;
      };
      _match_actor_role: {
        Args: { p_athlete_id: string; p_match_id: string };
        Returns: string;
      };
      _match_clarity_moments: { Args: { p_match_id: string }; Returns: Json };
      _match_countdown_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _match_current_primary: { Args: { p_match_id: string }; Returns: string };
      _match_footage_angle_counts: {
        Args: {
          p_completed_at: string;
          p_failure_code: string;
          p_status: string;
        };
        Returns: boolean;
      };
      _match_footage_settle_window: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _match_media_backing_off: {
        Args: { p_failures: number; p_last: string; p_now: string };
        Returns: boolean;
      };
      _match_media_gate: { Args: { p_match_id: string }; Returns: Json };
      _match_media_role: { Args: { p_match_id: string }; Returns: string };
      _match_media_role_for_path: {
        Args: { p_first_segment: string };
        Returns: string;
      };
      _match_media_tick_failed: {
        Args: { p_err: string; p_match_id: string; p_now: string };
        Returns: undefined;
      };
      _match_own_weight_rules: {
        Args: { p_match_id: string };
        Returns: boolean;
      };
      _match_plan_candidates_v1: { Args: { p_result: Json }; Returns: Json };
      _match_reel_states: { Args: { p_match_id: string }; Returns: Json };
      _match_requires_timekeeper: {
        Args: { p_match_id: string };
        Returns: boolean;
      };
      _match_scouting_video: { Args: { p_match_id: string }; Returns: string };
      _match_sync_backoff: { Args: { p_attempts: number }; Returns: string };
      _match_sync_deferred_to_highlights: {
        Args: { p_match_id: string; p_now?: string };
        Returns: boolean;
      };
      _match_sync_failed: {
        Args: { p_err: string; p_match_id: string; p_now: string };
        Returns: undefined;
      };
      _match_sync_save: {
        Args: {
          p_angles: string[];
          p_attempts: number;
          p_detail: string;
          p_elected: boolean;
          p_error?: string;
          p_match_id: string;
          p_primary: string;
          p_sig: string;
          p_status: string;
        };
        Returns: undefined;
      };
      _match_sync_signature: { Args: { p_match_id: string }; Returns: string };
      _match_usable_angles: { Args: { p_match_id: string }; Returns: string[] };
      _match_video_insert_context: {
        Args: { p_match_id: string };
        Returns: Record<string, unknown>;
      };
      _match_video_push_cutoff: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _match_video_push_names: {
        Args: { p_match_id: string; p_recipient: string };
        Returns: Record<string, unknown>;
      };
      _match_video_status: {
        Args: { p_match_id: string; p_now: string };
        Returns: Json;
      };
      _match_video_storage_path_ok: {
        Args: { p_match_id: string; p_path: string; p_uploaded_by: string };
        Returns: boolean;
      };
      _match_weight_check_state: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      _merge_client_settings: {
        Args: { p_defaults: Json; p_stored: Json };
        Returns: Json;
      };
      _multi_angle_highlights_active: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      _nearby_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          band_edges_m: number[];
          close_can_challenge: boolean;
          max_rows: number;
          radius_m: number;
          rate_window: string;
        }[];
      };
      _new_invite_token: { Args: Record<PropertyKey, never>; Returns: string };
      _new_short_code: { Args: Record<PropertyKey, never>; Returns: string };
      _new_timekeeper_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _normalize_invite_code: { Args: { p_code: string }; Returns: string };
      _ops_rebuild_audit: {
        Args: { p_action: string; p_match_id: string; p_payload: Json };
        Returns: string;
      };
      _ops_rebuild_replaced_touched: {
        Args: {
          p_athlete: string;
          p_match_id: string;
          p_replaced_id: string;
          p_replaced_live: number;
          p_since: string;
          p_vessel_id: string;
        };
        Returns: string;
      };
      _ops_rebuild_restore_vessel: {
        Args: {
          p_can_delete: boolean;
          p_case: string;
          p_stash: Json;
          p_vessel_id: string;
        };
        Returns: undefined;
      };
      _ops_rebuild_settle: { Args: { p_rebuild_id: string }; Returns: string };
      _ops_recut_late_angle_match: {
        Args: { p_dry_run: boolean; p_match_id: string; p_note: string };
        Returns: Json;
      };
      _ops_reprocess_eval: {
        Args: { p_allow_single_angle?: boolean; p_match_id: string };
        Returns: Json;
      };
      _ops_reprocess_planner_url: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _ops_reprocess_slicer_secret_set: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      _ops_rerender_candidates: {
        Args: { p_highlight_ids: string[]; p_rendered_before: string };
        Returns: {
          deferred_reason: string;
          highlight_id: string;
          live_ready_at: string;
          rendered_at: string;
          scope: string;
        }[];
      };
      _ops_rerender_mark_skip: {
        Args: { p_detail: string; p_highlight_id: string; p_reason: string };
        Returns: undefined;
      };
      _ow_cancel_weight_dispute: {
        Args: { p_match_id: string; p_outcome: string };
        Returns: undefined;
      };
      _ow_start_match: { Args: { p_match_id: string }; Returns: Json };
      _playback_backfill_in_flight: {
        Args: { p_lease_minutes?: number };
        Returns: number;
      };
      _playback_backfill_lease_minutes: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _playback_backfill_max_attempts: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _playback_settings_defaults: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      _playback_url_window_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _post_match_sync: { Args: { p_match_id: string }; Returns: number };
      _presence_guard_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          browse_rate: string;
          default_rate: string;
          max_speed_mps: number;
        }[];
      };
      _presence_movement_ok: {
        Args: {
          p_accuracy_m: number;
          p_athlete: string;
          p_captured_at: string;
          p_lat: number;
          p_lng: number;
        };
        Returns: boolean;
      };
      _process_match_sync: {
        Args: { p_force?: boolean; p_match_id: string; p_now?: string };
        Returns: Json;
      };
      _proximity_params: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accuracy_ceiling_m: number;
          allowance_cap_m: number;
          base_m: number;
          freshness: string;
        }[];
      };
      _public_highlight_item: {
        Args: { p_highlight_id: string; p_relation: string };
        Returns: Json;
      };
      _public_highlight_relation: {
        Args: {
          p_h: Omit<
            Database["public"]["Tables"]["video_highlights"]["Row"],
            Database["public"]["Tables"]["video_highlights"]["ComputedFields"]
          >;
          p_viewer: string;
        };
        Returns: string;
      };
      _public_highlight_unseen: {
        Args: { p_highlight_id: string; p_viewer: string };
        Returns: boolean;
      };
      _public_highlight_visible: {
        Args: {
          p_h: Omit<
            Database["public"]["Tables"]["video_highlights"]["Row"],
            Database["public"]["Tables"]["video_highlights"]["ComputedFields"]
          >;
          p_viewer: string;
        };
        Returns: boolean;
      };
      _public_highlights_active: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      _rating_v9_aged_rd: {
        Args: { p_at: string; p_last: string; p_rd: number; p_sigma: number };
        Returns: number;
      };
      _rating_v9_apply_match: { Args: { p_match_id: string }; Returns: Json };
      _rating_v9_cutover: { Args: { p_reason: string }; Returns: number };
      _rating_v9_g: { Args: { p_phi: number }; Returns: number };
      _rating_v9_logistic: { Args: { p_x: number }; Returns: number };
      _rating_v9_params: { Args: Record<PropertyKey, never>; Returns: Json };
      _rating_v9_preflight: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _rating_v9_rated_matches: {
        Args: Record<PropertyKey, never>;
        Returns: {
          match_id: string;
          ord: number;
        }[];
      };
      _rating_v9_replay_all: { Args: { p_reason: string }; Returns: number };
      _rating_v9_replay_summary: { Args: { p_matches: number }; Returns: Json };
      _rating_v9_update: {
        Args: {
          p_at: string;
          p_last_a: string;
          p_last_b: string;
          p_outcome: string;
          p_prior: number;
          p_rating_a: number;
          p_rating_b: number;
          p_rd_a: number;
          p_rd_b: number;
          p_vol_a: number;
          p_vol_b: number;
          p_weight_a: number;
          p_weight_b: number;
        };
        Returns: {
          delta_a: number;
          delta_b: number;
          expected_a: number;
          expected_b: number;
          floor_hit_a: boolean;
          floor_hit_b: boolean;
          rating_a_after: number;
          rating_b_after: number;
          rd_a_after: number;
          rd_a_aged: number;
          rd_b_after: number;
          rd_b_aged: number;
          rematch_weight: number;
          vol_a_after: number;
          vol_b_after: number;
          weight_offset: number;
          win_prob_a: number;
        }[];
      };
      _rating_v9_volatility: {
        Args: { p_dl: number; p_phi: number; p_sigma: number; p_v: number };
        Returns: number;
      };
      _reap_stale_highlight_claim: {
        Args: { p_expected_claimed_at: string; p_highlight_id: string };
        Returns: string;
      };
      _reap_stale_highlight_plan_claim: {
        Args: { p_expected_claimed_at: string; p_plan_id: string };
        Returns: string;
      };
      _redispatch_pending_highlight: {
        Args: {
          p_expected_pending_since: string;
          p_expected_redispatched_at: string;
          p_highlight_id: string;
        };
        Returns: boolean;
      };
      _redispatch_pending_highlight_plan: {
        Args: {
          p_expected_pending_since: string;
          p_expected_redispatched_at: string;
          p_plan_id: string;
        };
        Returns: boolean;
      };
      _refresh_match_footage_verdict: {
        Args: { p_match_id: string };
        Returns: undefined;
      };
      _request_client_caps: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      _request_has_cap: { Args: { p_cap: string }; Returns: boolean };
      _request_platform: { Args: Record<PropertyKey, never>; Returns: string };
      _resolve_invite: {
        Args: { p_code: string; p_kind?: string; p_token: string };
        Returns: {
          challenge_id: string | null;
          claimed_at: string | null;
          claimed_by: string | null;
          code_expires_at: string | null;
          created_at: string;
          entry_point: string | null;
          id: string;
          inviter_id: string;
          inviter_ow_capable: boolean;
          inviter_tk_capable: boolean;
          inviter_tk2_capable: boolean;
          kind: string;
          link_expires_at: string | null;
          public_token: string | null;
          revoked_at: string | null;
          short_code: string | null;
          status: string;
          token_hash: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "invites";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      _result_edit_rerender_match: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      _retire_orphan_unlisted_gyms: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _revive_retired_unlisted_gyms: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _scrub_highlight_message: {
        Args: { p_max?: number; p_text: string };
        Returns: string;
      };
      _set_match_highlight_plan_ready_ops: {
        Args: {
          p_analysis: Json;
          p_invalid_moment_count: number;
          p_latency_ms: number;
          p_model: string;
          p_plan_id: string;
          p_prompt_version: string;
          p_rebuild_id: string;
          p_result: Json;
          p_selections: Json;
          p_timeline_duration_ms: number;
          p_usage: Json;
        };
        Returns: Json;
      };
      _set_my_home_gym_lock_caller: {
        Args: { p_athlete: string };
        Returns: string;
      };
      _single_angle_breakdown: { Args: { p_match_id: string }; Returns: Json };
      _slicer_queue_snapshot: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      _sso_photo_url: { Args: { p_meta: Json }; Returns: string };
      _start_blocked_reason: {
        Args: {
          p_challenge_id: string;
          p_has_reading: boolean;
          p_proximity: Json;
        };
        Returns: string;
      };
      _start_invite_booking: {
        Args: { p_challenge_id: string; p_trigger?: string };
        Returns: string;
      };
      _storage_object_size: { Args: { p_metadata: Json }; Returns: number };
      _stranded_chunk_batch: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _stranded_chunk_grace: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _stranded_chunk_max_redispatches: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _sweep_unlisted_gym_three_alerts: {
        Args: { p_limit?: number; p_pivot?: string };
        Returns: Json;
      };
      _sweep_unlisted_gyms: { Args: Record<PropertyKey, never>; Returns: Json };
      _sync_gym_chat_members: { Args: { p_gym_id: string }; Returns: number };
      _sync_source_rank: { Args: { p_source: string }; Returns: number };
      _timekeeper_busy: { Args: { p_athlete: string }; Returns: boolean };
      _timekeeper_sheet: {
        Args: {
          p_match_id: string;
          p_row: Omit<
            Database["public"]["Tables"]["match_timekeeper_codes"]["Row"],
            Database["public"]["Tables"]["match_timekeeper_codes"]["ComputedFields"]
          >;
          p_tk: string;
        };
        Returns: Json;
      };
      _tk_busy_as: {
        Args: {
          p_athlete: string;
          p_count_requests: boolean;
          p_match_id: string;
        };
        Returns: string;
      };
      _tk_cancel: {
        Args: { p_left_reason?: string; p_match_id: string; p_reason: string };
        Returns: undefined;
      };
      _tk_cancel_before_start: { Args: { p_match_id: string }; Returns: Json };
      _tk_candidate_card: {
        Args: {
          p_band: string;
          p_busy_as: string;
          p_challenger: string;
          p_opponent: string;
          p_person: string;
          p_picked_by: string;
          p_queue_status: string;
        };
        Returns: Json;
      };
      _tk_check_opponent_weight: {
        Args: { p_match_id: string; p_verdict: string; p_weight_seen?: number };
        Returns: Json;
      };
      _tk_code_path_refusal: { Args: { p_match_id: string }; Returns: Json };
      _tk_confirm_match_result: {
        Args: { p_expected_edit_count?: number; p_match_id: string };
        Returns: Json;
      };
      _tk_due_step: { Args: { p_match_id: string }; Returns: string };
      _tk_edit_guard: {
        Args: {
          p_caller: string;
          p_expected_edit_count: number;
          p_finish_time_seconds: number;
          p_match_id: string;
        };
        Returns: undefined;
      };
      _tk_flag: {
        Args: { p_kind: string; p_match_id: string };
        Returns: boolean;
      };
      _tk_flag_apply: {
        Args: { p_match_id: string; p_step: string };
        Returns: undefined;
      };
      _tk_flag_cancel_limited_until: {
        Args: { p_athlete: string };
        Returns: string;
      };
      _tk_flag_due: { Args: { p_match_id: string }; Returns: string };
      _tk_invitee_refusal: {
        Args: { p_athlete: string; p_match_id: string };
        Returns: string;
      };
      _tk_lapse_request: { Args: { p_request_id: string }; Returns: boolean };
      _tk_last_ended_seat: { Args: { p_athlete: string }; Returns: Json };
      _tk_leave_as_timekeeper: { Args: { p_match_id: string }; Returns: Json };
      _tk_limit: { Args: { p_name: string }; Returns: number };
      _tk_match_athletes: { Args: { p_match_id: string }; Returns: string[] };
      _tk_nearby_bands: {
        Args: { p_athletes: string[] };
        Returns: {
          athlete_id: string;
          band_rank: number;
          distance_band: string;
        }[];
      };
      _tk_notify: {
        Args: {
          p_kind: string;
          p_match_id: string;
          p_recipients: string[];
          p_subject_id: string;
        };
        Returns: number;
      };
      _tk_notify_seat_ended: {
        Args: { p_match_id: string; p_reason: string; p_timekeeper: string };
        Returns: undefined;
      };
      _tk_offline_since: { Args: { p_match_id: string }; Returns: string };
      _tk_pause_match: { Args: { p_match_id: string }; Returns: Json };
      _tk_person_relation: {
        Args: { p_challenger: string; p_opponent: string; p_person: string };
        Returns: Json;
      };
      _tk_queue_advance: {
        Args: { p_cause: string; p_match_id: string };
        Returns: string;
      };
      _tk_queue_apply: {
        Args: { p_match_id: string; p_step: string };
        Returns: undefined;
      };
      _tk_queue_close: {
        Args: { p_match_id: string; p_reason: string };
        Returns: undefined;
      };
      _tk_queue_due: { Args: { p_match_id: string }; Returns: string };
      _tk_queue_seed: { Args: { p_match_id: string }; Returns: boolean };
      _tk_queue_state: { Args: { p_match_id: string }; Returns: Json };
      _tk_record_match_result: {
        Args: {
          p_finish_time_seconds?: number;
          p_match_id: string;
          p_result: string;
          p_submission_type_code?: string;
          p_winner_id?: string;
        };
        Returns: Json;
      };
      _tk_resume_match: { Args: { p_match_id: string }; Returns: Json };
      _tk_reweigh_for_match: {
        Args: { p_match_id: string; p_weight: number };
        Returns: Json;
      };
      _tk_seat_state: {
        Args: { p_match_id: string };
        Returns: {
          away_since: string;
          cant_film_since: string;
          live_away_at: string;
          seat_fail_at: string;
          seated_at: string;
          state: string;
        }[];
      };
      _tk_seat_timekeeper: {
        Args: { p_athlete_id: string; p_match_id: string };
        Returns: undefined;
      };
      _tk_set_match_recording_intent: {
        Args: { p_intends: boolean; p_match_id: string };
        Returns: Json;
      };
      _tk_start_blockers: { Args: { p_match_id: string }; Returns: string[] };
      _tk_start_match: { Args: { p_match_id: string }; Returns: Json };
      _tk_throttle_hit: {
        Args: {
          p_athlete: string;
          p_kind: string;
          p_max: number;
          p_window: string;
        };
        Returns: boolean;
      };
      _tk_tick_match: { Args: { p_match_id: string }; Returns: string };
      _tk_under_profile_lbs: {
        Args: { p_athlete_id: string; p_match_id: string };
        Returns: number;
      };
      _tk_unseat_before_start: {
        Args: { p_match_id: string; p_reason?: string };
        Returns: undefined;
      };
      _tk_weight_write: {
        Args: {
          p_after_ready?: boolean;
          p_athlete_id: string;
          p_match_id: string;
          p_source: string;
          p_weight: number;
        };
        Returns: undefined;
      };
      _tk_window: { Args: { p_name: string }; Returns: string };
      _tk_write_result: {
        Args: {
          p_actor: string;
          p_finish_time_seconds?: number;
          p_match_id: string;
          p_result: string;
          p_submission_type_code?: string;
          p_winner_id?: string;
        };
        Returns: Json;
      };
      _unlisted_gym_groups: {
        Args: { p_gym_id?: string; p_with_athletes?: boolean };
        Returns: {
          athlete_count: number;
          city_label: string;
          entries: Json;
          entry_count: number;
          group_id: string;
          has_staff_claim: boolean;
          likely_match: Json;
          waiting_days: number;
        }[];
      };
      _upload_reminder_angles: {
        Args: { p_limit?: number; p_now: string };
        Returns: {
          bytes_confirmed: number;
          decision: string;
          ended_at: string;
          film_window_until: string;
          is_last: boolean;
          match_id: string;
          next_slot_after: number;
          progress_pct: number;
          recipient_id: string;
          recipient_role: string;
          reminder_case: string;
          reminders_sent: number;
          slot_at: string;
          slot_index: number;
          tz: string;
        }[];
      };
      _upload_reminder_config: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      _upload_reminder_plan: {
        Args: { p_limit?: number; p_now: string };
        Returns: {
          angles: Json;
          is_last: boolean;
          match_ids: string[];
          match_label: string;
          opponent_name: string;
          primary_match_id: string;
          progress_pct: number;
          recipient_id: string;
          recipient_role: string;
          slot_key: string;
          variant: string;
        }[];
      };
      _upload_reminder_slot_at: {
        Args: { p_end: string; p_slot: Json; p_tz: string };
        Returns: string;
      };
      _upload_reminder_tz: {
        Args: { p_athlete: string; p_default: string };
        Returns: string;
      };
      _upload_reminder_valid_tz: { Args: { p_tz: string }; Returns: string };
      _upload_reminders_active: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      _valid_invite_token: { Args: { p_token: string }; Returns: boolean };
      _validate_arena_ranges: { Args: { p_merged: Json }; Returns: string };
      _validate_highlight_feedback: {
        Args: { p_chips: string[]; p_free_text: string; p_rating: number };
        Returns: string;
      };
      _validate_playback_settings: {
        Args: { p_merged: Json };
        Returns: string;
      };
      _video_repath_is_free: {
        Args: { p_failure_code: string; p_status: string };
        Returns: boolean;
      };
      _video_reslice_max: { Args: Record<PropertyKey, never>; Returns: number };
      _video_stall_window: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _video_upload_budget: {
        Args: { p_athlete_id: string };
        Returns: Record<string, unknown>;
      };
      _video_upload_daily_cap: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      _video_upload_gate_reason: {
        Args: { p_athlete_id: string };
        Returns: string;
      };
      _weaker_sync_source: {
        Args: { p_a: string; p_b: string };
        Returns: string;
      };
      abandon_match_video_upload: {
        Args: { p_video_id: string };
        Returns: Json;
      };
      accept_friend_request: { Args: { p_athlete_id: string }; Returns: Json };
      accept_join_invite: {
        Args: { p_gateway?: string; p_platform?: string; p_token: string };
        Returns: Json;
      };
      add_timekeeper_to_queue: {
        Args: { p_invitee_id: string; p_match_id: string };
        Returns: Json;
      };
      admin_add_gym_manager: {
        Args: { p_athlete_id: string; p_gym_id: string };
        Returns: undefined;
      };
      admin_detach_athlete: {
        Args: { p_athlete_id: string; p_gym_id: string };
        Returns: Json;
      };
      admin_get_server_setting: { Args: { p_key: string }; Returns: Json };
      admin_get_tk_metrics: {
        Args: { p_days?: number; p_view: string };
        Returns: Json;
      };
      admin_get_unlisted_gym_group: {
        Args: { p_gym_id: string };
        Returns: Json;
      };
      admin_invite_funnel: {
        Args: { p_channel?: string; p_since: string };
        Returns: Json;
      };
      admin_invite_leaderboard: { Args: { p_since: string }; Returns: Json };
      admin_list_athletes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          display_name: string;
          id: string;
          platform_role: Database["public"]["Enums"]["platform_role"];
          primary_gym_id: string;
          primary_gym_name: string;
        }[];
      };
      admin_list_content_reports: {
        Args: { p_limit?: number; p_status?: string };
        Returns: {
          created_at: string;
          details: string;
          id: string;
          reason: string;
          reported_athlete_id: string;
          reported_display_name: string;
          reported_open_reports: number;
          reporter_display_name: string;
          reporter_id: string;
          resolution_note: string;
          reviewed_at: string;
          reviewed_by: string;
          status: string;
          target_id: string;
          target_type: string;
        }[];
      };
      admin_list_gym_merges: {
        Args: { p_limit?: number };
        Returns: {
          actor_athlete_id: string;
          actor_display_name: string;
          athlete_count: number;
          can_undo: boolean;
          created_at: string;
          merge_log_id: number;
          merged_city_label: string;
          merged_gym_id: string;
          merged_gym_name: string;
          target_gym_id: string;
          target_gym_name: string;
          undone_at: string;
          via: string;
        }[];
      };
      admin_list_invite_attributions: {
        Args: { p_limit?: number; p_since: string };
        Returns: Json;
      };
      admin_list_invite_farming: { Args: { p_since?: string }; Returns: Json };
      admin_list_live_sessions: {
        Args: { p_athlete_id?: string; p_since: string };
        Returns: Json;
      };
      admin_list_managed_gyms: {
        Args: { p_athlete_id: string };
        Returns: {
          city: string;
          granted_at: string;
          gym_id: string;
          gym_name: string;
        }[];
      };
      admin_list_no_jiujitsu_matches: {
        Args: { p_limit?: number; p_since?: string };
        Returns: {
          angles_false: number;
          angles_total: number;
          angles_true: number;
          angles_unknown: number;
          cleared_at: string;
          currently_flagged: boolean;
          first_flagged_at: string;
          flag_count: number;
          flagged_at: string;
          latest_verdict_at: string;
          match_completed_at: string;
          match_id: string;
          match_result: string;
          match_status: string;
          match_type: string;
          participants: Json;
          videos: Json;
        }[];
      };
      admin_list_no_match_videos: {
        Args: { p_limit?: number; p_since?: string };
        Returns: {
          analysis_id: string;
          analyzed_at: string;
          current_match_detected: boolean;
          match_completed_at: string;
          match_id: string;
          match_result: string;
          match_status: string;
          match_type: string;
          no_match_count: number;
          no_match_reason: string;
          participants: Json;
          superseded: boolean;
          uploaded_by: string;
          uploader_name: string;
          verdict_count: number;
          verdict_id: number;
          verdict_storage_path: string;
          video_created_at: string;
          video_id: string;
          video_status: string;
        }[];
      };
      admin_list_ranking_hidden: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_url: string;
          current_elo: number;
          display_name: string;
          first_name: string;
          id: string;
          last_name: string;
          profile_photo_url: string;
          rated_match_count: number;
          status: string;
        }[];
      };
      admin_list_repeat_disputers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          athlete_id: string;
          display_name: string;
          last_lost_at: string;
          lost_disputes_30d: number;
          lost_match_ids: string[];
          total_disputes_30d: number;
        }[];
      };
      admin_list_repeat_flaggers: {
        Args: { p_days?: number };
        Returns: {
          athlete_id: string;
          cancels: number;
          display_name: string;
          last_cancel_at: string;
          limited_until: string;
        }[];
      };
      admin_list_timekeeper_reviews: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      admin_list_unlisted_gym_groups: {
        Args: { p_limit?: number };
        Returns: {
          athlete_count: number;
          city_label: string;
          entries: Json;
          entry_count: number;
          group_id: string;
          has_staff_claim: boolean;
          likely_match: Json;
          waiting_days: number;
        }[];
      };
      admin_merge_gyms: {
        Args: { p_entry_ids: string[]; p_target_gym_id: string };
        Returns: Json;
      };
      admin_publish_gym: {
        Args: {
          p_city_label: string;
          p_grant_manager?: boolean;
          p_gym_id: string;
          p_instagram?: string;
          p_merge_entry_ids?: string[];
          p_name: string;
        };
        Returns: Json;
      };
      admin_remove_gym_manager: {
        Args: { p_athlete_id: string; p_gym_id: string };
        Returns: undefined;
      };
      admin_remove_profile_photo: {
        Args: { p_athlete_id: string; p_report_id?: string };
        Returns: Json;
      };
      admin_rename_unlisted_gym: {
        Args: { p_city_label?: string; p_gym_id: string; p_name: string };
        Returns: Json;
      };
      admin_renormalize_gyms: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      admin_replay_ratings: { Args: { p_dry_run?: boolean }; Returns: Json };
      admin_resolve_content_report: {
        Args: { p_note?: string; p_report_id: string; p_status: string };
        Returns: undefined;
      };
      admin_resolve_timekeeper_review: {
        Args: {
          p_action: string;
          p_finish_time_seconds?: number;
          p_match_id: string;
          p_note?: string;
          p_result?: string;
          p_submission_type_code?: string;
          p_winner_id?: string;
        };
        Returns: Json;
      };
      admin_search_athletes: {
        Args: { p_query: string };
        Returns: {
          display_name: string;
          id: string;
          platform_role: Database["public"]["Enums"]["platform_role"];
        }[];
      };
      admin_set_app_version_policy: {
        Args: {
          p_message: string;
          p_min_supported_version: string;
          p_platform: string;
          p_recommended_version: string;
        };
        Returns: undefined;
      };
      admin_set_client_setting: {
        Args: { p_key: string; p_value: Json };
        Returns: Json;
      };
      admin_set_feature_flag: {
        Args: { p_enabled: boolean; p_key: string };
        Returns: undefined;
      };
      admin_set_platform_role: {
        Args: {
          p_athlete_id: string;
          p_role: Database["public"]["Enums"]["platform_role"];
        };
        Returns: undefined;
      };
      admin_set_ranking_hidden: {
        Args: { p_athlete_id: string; p_hidden: boolean };
        Returns: undefined;
      };
      admin_set_server_setting: {
        Args: { p_key: string; p_value: Json };
        Returns: Json;
      };
      admin_undo_gym_merge: { Args: { p_merge_log_id: number }; Returns: Json };
      answer_weight_flag: {
        Args: {
          p_match_id: string;
          p_new_weight?: number;
          p_opponent_weight_seen?: number;
        };
        Returns: Json;
      };
      app_setting: { Args: { p_name: string }; Returns: string };
      app_version_cmp: { Args: { a: string; b: string }; Returns: number };
      apply_highlight_regeneration: {
        Args: {
          p_ai_latency_ms: number;
          p_ai_model: string;
          p_ai_output: Json;
          p_ai_prompt_version: string;
          p_change_summary: string;
          p_feedback_id: string;
          p_identity_side: string;
          p_segments: Json;
        };
        Returns: Json;
      };
      assert_live_presence_healthy: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      assert_orphaned_object_sweep_healthy: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      auth_athlete_id: { Args: Record<PropertyKey, never>; Returns: string };
      auto_confirm_locked_results: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      backfill_superseded_highlights: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      begin_highlight_regeneration: {
        Args: {
          p_athlete_id: string;
          p_chips: string[];
          p_free_text: string;
          p_highlight_id: string;
          p_rating: number;
        };
        Returns: Json;
      };
      block_athlete: { Args: { p_athlete_id: string }; Returns: undefined };
      calculate_elo_stakes: {
        Args: {
          challenger_elo: number;
          challenger_weight?: number;
          k_factor?: number;
          opponent_elo: number;
          opponent_weight?: number;
        };
        Returns: Json;
      };
      can_control_match: {
        Args: {
          p_caller_id: string;
          p_match_id: string;
          p_timekeeper_id: string;
        };
        Returns: boolean;
      };
      can_create_challenge:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { p_opponent_id?: string }; Returns: boolean };
      can_upload_match_video: {
        Args: { p_file_size_bytes?: number; p_match_id: string };
        Returns: Json;
      };
      cancel_friend_request: { Args: { p_athlete_id: string }; Returns: Json };
      cancel_session_match: { Args: { p_match_id: string }; Returns: Json };
      cancel_timekeeper_search: { Args: { p_match_id: string }; Returns: Json };
      check_opponent_weight: {
        Args: { p_match_id: string; p_verdict: string; p_weight_seen?: number };
        Returns: Json;
      };
      claim_challenge_invite: {
        Args: {
          p_accuracy_m?: number;
          p_code?: string;
          p_first_touch_at?: string;
          p_gateway?: string;
          p_lat?: number;
          p_lng?: number;
          p_platform?: string;
          p_token?: string;
        };
        Returns: Json;
      };
      claim_highlight_for_render: {
        Args: { p_deadline_seconds?: number; p_highlight_id: string };
        Returns: {
          athlete_id: string;
          audio_bed_video_id: string;
          audio_mode: string;
          claimed_at: string;
          id: string;
          match_video_id: string;
          poster_path: string;
          primary_video_id: string;
          render_attempts: number;
          segments: Json;
          source_normalized_path: string;
          source_storage_path: string;
          sources: Json;
          storage_path: string;
        }[];
      };
      claim_highlight_plan: {
        Args: { p_deadline_seconds?: number; p_plan_id: string };
        Returns: {
          appearance_hint: string;
          athletes: Json;
          claimed_at: string;
          id: string;
          match_id: string;
          match_type: string;
          match_video_id: string;
          plan_attempts: number;
          recorded_result: Json;
          source_normalized_path: string;
          source_storage_path: string;
        }[];
      };
      claim_match_highlight_plan: {
        Args: { p_deadline_seconds?: number; p_plan_id: string };
        Returns: {
          angles: Json;
          athletes: Json;
          claimed_at: string;
          dispatch_reason: string;
          id: string;
          match_completed_at: string;
          match_id: string;
          match_started_at: string;
          match_type: string;
          plan_attempts: number;
          primary_video_id: string;
          recorded_result: Json;
          version: number;
        }[];
      };
      claim_orphaned_storage_objects: {
        Args: { p_limit?: number };
        Returns: Json;
      };
      claim_playback_backfill: {
        Args: {
          p_lease_minutes?: number;
          p_profile: string;
          p_video_id: string;
        };
        Returns: Json;
      };
      claim_video_for_merging: {
        Args: { p_stale_minutes?: number; p_video_id: string };
        Returns: {
          id: string;
          requested_tier: string;
        }[];
      };
      claim_video_for_slicing: {
        Args: { p_stale_minutes?: number; p_video_id: string };
        Returns: {
          file_size_bytes: number;
          id: string;
          match_id: string;
          storage_path: string;
          uploaded_by: string;
        }[];
      };
      cleanup_orphaned_chunk_objects: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      clear_active_avatar: { Args: Record<PropertyKey, never>; Returns: Json };
      confirm_match_result: {
        Args: { p_expected_edit_count?: number; p_match_id: string };
        Returns: Json;
      };
      create_direct_conversation: {
        Args: { p_other_athlete_id: string };
        Returns: Json;
      };
      create_invite: { Args: { p_entry_point?: string }; Returns: Json };
      create_session: {
        Args: {
          p_gym_id: string;
          p_max_participants?: number;
          p_notes?: string;
          p_scheduled_end: string;
          p_scheduled_start: string;
          p_title?: string;
        };
        Returns: string;
      };
      create_session_from_template: {
        Args: { p_scheduled_start?: string; p_template_id: string };
        Returns: string;
      };
      create_session_match: {
        Args: {
          p_opponent_id: string;
          p_session_id: string;
          p_timekeeper_id?: string;
        };
        Returns: Json;
      };
      decide_weight_flag: {
        Args: { p_decision: string; p_match_id: string };
        Returns: Json;
      };
      decline_friend_request: {
        Args: { p_athlete_id: string; p_block?: boolean };
        Returns: Json;
      };
      decline_timekeeper_standby: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      delete_athlete_account: {
        Args: { p_auth_user_id: string };
        Returns: Json;
      };
      dismiss_match_upload_reminder: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      dispute_match_result: {
        Args: { p_match_id: string; p_reason?: string };
        Returns: Json;
      };
      edit_match_result: {
        Args: {
          p_expected_edit_count?: number;
          p_finish_time_seconds?: number;
          p_match_id: string;
          p_result: string;
          p_submission_type_code?: string;
          p_winner_id?: string;
        };
        Returns: Json;
      };
      elect_match_primary_video: {
        Args: { p_match_id: string };
        Returns: string;
      };
      enable_multi_angle_highlights: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      end_match: { Args: { p_match_id: string }; Returns: Json };
      end_match_clock: {
        Args: { p_final_elapsed_s: number; p_match_id: string };
        Returns: Json;
      };
      enqueue_highlight_plan: {
        Args: { p_match_video_id: string };
        Returns: string;
      };
      evaluate_match_media: {
        Args: { p_match_id: string; p_now?: string };
        Returns: Json;
      };
      expected_match_angles: { Args: { p_match_id: string }; Returns: number };
      expire_pending_challenges: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      expire_stale_invites: { Args: Record<PropertyKey, never>; Returns: Json };
      expire_stale_live_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      extend_timekeeper_search: { Args: { p_match_id: string }; Returns: Json };
      fail_highlight_regeneration: {
        Args: { p_detail: string; p_feedback_id: string; p_outcome: string };
        Returns: undefined;
      };
      fail_stalled_video_analyses: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      finalize_pending_merges: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      finish_orphaned_storage_sweep: {
        Args: { p_error?: string; p_removed: number; p_run_id: number };
        Returns: boolean;
      };
      finish_playback_backfill: {
        Args: { p_error?: string; p_video_id: string };
        Returns: undefined;
      };
      flag_opponent_weight: { Args: { p_match_id: string }; Returns: Json };
      flip_landed_video_reservations: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      get_admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json };
      get_arena_data: { Args: { p_limit?: number }; Returns: Json };
      get_arena_nearby: { Args: Record<PropertyKey, never>; Returns: Json };
      get_athlete_avatars: { Args: { p_athlete_id: string }; Returns: Json };
      get_athlete_profile_stills: {
        Args: { p_athlete_id: string };
        Returns: Json;
      };
      get_athlete_public_highlights: {
        Args: {
          p_athlete_id: string;
          p_before?: string;
          p_before_id?: string;
          p_limit?: number;
        };
        Returns: Json;
      };
      get_athlete_relationship: {
        Args: { p_athlete_id: string };
        Returns: Json;
      };
      get_athlete_stats: {
        Args: { p_athlete_id: string };
        Returns: {
          best_win_streak: number;
          draws: number;
          losses: number;
          total_matches: number;
          win_streak: number;
          wins: number;
        }[];
      };
      get_athlete_videos: {
        Args: { p_athlete_id: string; p_limit?: number };
        Returns: Json;
      };
      get_athletes_stats: {
        Args: { p_athlete_ids: string[] };
        Returns: {
          athlete_id: string;
          draws: number;
          losses: number;
          total_matches: number;
          wins: number;
        }[];
      };
      get_challenge_timekeeper_candidates: {
        Args: { p_challenge_id: string };
        Returns: Json;
      };
      get_chunk_video_id: { Args: { p_chunk_id: string }; Returns: string };
      get_conversations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          conversation_id: string;
          conversation_type: Database["public"]["Enums"]["conversation_type_enum"];
          gym_id: string;
          gym_name: string;
          last_message_body: string;
          last_message_created_at: string;
          last_message_sender_id: string;
          last_message_type: Database["public"]["Enums"]["message_type_enum"];
          other_athlete_display_name: string;
          other_athlete_id: string;
          other_athlete_profile_photo_url: string;
          unread_count: number;
        }[];
      };
      get_dashboard_summary: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_elo_history: {
        Args: { p_athlete_id: string; p_since?: string };
        Returns: {
          created_at: string;
          delta: number;
          match_id: string;
          rating_after: number;
          rating_before: number;
        }[];
      };
      get_friend_requests: { Args: Record<PropertyKey, never>; Returns: Json };
      get_gym_athlete_detail: {
        Args: { p_athlete_id: string; p_gym_id: string };
        Returns: Json;
      };
      get_gym_ladder: {
        Args: { p_city?: string; p_range?: string };
        Returns: {
          athlete_count: number;
          avg_elo: number;
          city: string;
          gym_id: string;
          gym_name: string;
          match_count: number;
          momentum: number;
        }[];
      };
      get_gym_member_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gym_id: string;
          member_count: number;
        }[];
      };
      get_gym_roster: {
        Args: { p_gym_id: string };
        Returns: {
          athlete_id: string;
          current_elo: number;
          display_name: string;
          draws: number;
          elo_delta: number;
          is_provisional: boolean;
          last_active: string;
          losses: number;
          wins: number;
        }[];
      };
      get_gym_stats: {
        Args: { p_gym_id: string; p_range?: string };
        Returns: Json;
      };
      get_gym_stats_by_elo_range: {
        Args: { p_gym_id: string; p_range?: string };
        Returns: Json;
      };
      get_highlight_detail: { Args: { p_highlight_id: string }; Returns: Json };
      get_highlight_flags: { Args: Record<PropertyKey, never>; Returns: Json };
      get_highlight_progress: {
        Args: { p_match_video_id: string };
        Returns: Json;
      };
      get_highlight_render_context: {
        Args: { p_highlight_id: string };
        Returns: Json;
      };
      get_invite_preview_server: { Args: { p_token: string }; Returns: Json };
      get_leaderboard: {
        Args: { p_limit?: number };
        Returns: {
          current_elo: number;
          display_name: string;
          gender: string;
          gyms: Json;
          id: string;
          primary_gym_id: string;
          profile_photo_url: string;
          rank: number;
        }[];
      };
      get_match_breakdown: { Args: { p_match_id: string }; Returns: Json };
      get_match_details: { Args: { p_match_id: string }; Returns: Json };
      get_match_history: {
        Args: { p_athlete_id: string; p_since?: string };
        Returns: {
          athlete_outcome: Database["public"]["Enums"]["participant_outcome_enum"];
          completed_at: string;
          elo_after: number;
          elo_before: number;
          elo_delta: number;
          finish_time_seconds: number;
          match_id: string;
          match_type: Database["public"]["Enums"]["match_type_enum"];
          opponent_display_name: string;
          opponent_elo_at_time: number;
          opponent_id: string;
          result: Database["public"]["Enums"]["match_result_enum"];
          submission_type_code: string;
          submission_type_display_name: string;
        }[];
      };
      get_match_rank_change: { Args: { p_match_id: string }; Returns: Json };
      get_match_sync_sources: { Args: { p_match_id: string }; Returns: Json };
      get_match_timekeeper_code: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      get_match_video_status: { Args: { p_match_id: string }; Returns: Json };
      get_match_videos: { Args: { p_match_id: string }; Returns: Json };
      get_match_weight_checks: { Args: { p_match_id: string }; Returns: Json };
      get_my_block_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      get_my_blocked_athletes: {
        Args: Record<PropertyKey, never>;
        Returns: {
          athlete_id: string;
          blocked_at: string;
          display_name: string;
        }[];
      };
      get_my_bookings: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_friends: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_highlights: {
        Args: {
          p_before?: string;
          p_before_id?: string;
          p_limit?: number;
          p_unseen_only?: boolean;
        };
        Returns: Json;
      };
      get_my_invite_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_inviter_gym: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_legal_acceptance: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_my_match_library: {
        Args: { p_before?: string; p_before_id?: string; p_limit?: number };
        Returns: Json;
      };
      get_my_timekeeper_standby: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_my_timekeeping_match: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_my_timekeeping_stats: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_or_create_personal_invite: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_playback_settings: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_playback_url_target: {
        Args: { p_rendition?: string; p_video_id: string };
        Returns: Json;
      };
      get_public_flags: { Args: Record<PropertyKey, never>; Returns: Json };
      get_public_highlight_detail: {
        Args: { p_highlight_id: string };
        Returns: Json;
      };
      get_public_highlights: {
        Args: {
          p_before?: string;
          p_before_id?: string;
          p_circle?: string;
          p_limit?: number;
        };
        Returns: Json;
      };
      get_rankings_settings: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      get_rating_stakes: {
        Args: { p_match_id?: string; p_opponent_id: string };
        Returns: Json;
      };
      get_recent_activity: {
        Args: { p_limit?: number };
        Returns: {
          completed_at: string;
          loser_id: string;
          loser_name: string;
          loser_photo_url: string;
          match_id: string;
          match_type: string;
          result: string;
          winner_id: string;
          winner_name: string;
          winner_photo_url: string;
        }[];
      };
      get_scouting_matchup: { Args: { p_opponent_id: string }; Returns: Json };
      get_scouting_report: { Args: { p_opponent_id: string }; Returns: Json };
      get_session_lobby: { Args: { p_session_id: string }; Returns: Json };
      get_submission_breakdown: {
        Args: { p_athlete_id: string; p_outcome?: string; p_since?: string };
        Returns: {
          count: number;
          submission_type_code: string;
          submission_type_display_name: string;
        }[];
      };
      get_timekeeper_candidates: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      get_timekeeper_match_state: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      get_timekeeper_request: { Args: { p_request_id: string }; Returns: Json };
      get_unread_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          conversation_id: string;
          unread_count: number;
        }[];
      };
      get_video_analysis: { Args: { p_video_id: string }; Returns: Json };
      get_video_progress: { Args: { p_video_id: string }; Returns: Json };
      get_weight_division: { Args: { p_weight: number }; Returns: number };
      gym_city_key: {
        Args: { p_city: string; p_country: string; p_region: string };
        Returns: string;
      };
      gym_city_suggestions: {
        Args: { p_limit?: number };
        Returns: {
          city: string;
          city_label: string;
          country: string;
          gym_count: number;
          region: string;
        }[];
      };
      gym_core_key: {
        Args: { p_city?: string; p_name: string };
        Returns: string;
      };
      gym_normalizer_version: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      highlight_plan_deadline_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      highlight_render_deadline_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      increment_chunks_completed: {
        Args: { p_video_id: string };
        Returns: boolean;
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_conversation_participant: {
        Args: { p_conversation_id: string };
        Returns: boolean;
      };
      is_direct_conversation_blocked: {
        Args: { p_conversation_id: string };
        Returns: boolean;
      };
      is_founder: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_friend_requests_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_gym_manager: { Args: { p_gym_id: string }; Returns: boolean };
      is_highlight_rendering_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_highlight_share_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_invites_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_match_location_required: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_match_proximity_required: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_match_video_participant: {
        Args: { p_video_id: string };
        Returns: boolean;
      };
      is_multi_angle_highlights_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_multi_angle_sync_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_opponent_weight_check_required: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_public_highlights_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_timekeeper_mode_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_timekeeper_weight_check_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_valid_instagram_handle: { Args: { p: string }; Returns: boolean };
      is_video_upload_allowed: {
        Args: { p_athlete_id: string };
        Returns: boolean;
      };
      is_video_visible: { Args: { p_video_id: string }; Returns: boolean };
      join_match_as_timekeeper: { Args: { p_code: string }; Returns: Json };
      leave_match_as_timekeeper: {
        Args: { p_match_id: string };
        Returns: Json;
      };
      log_gym_city_unsupported: {
        Args: { p_city_text: string; p_gym_name?: string };
        Returns: undefined;
      };
      log_highlight_share_event: {
        Args: { p_detail?: Json; p_highlight_id: string; p_step: string };
        Returns: undefined;
      };
      log_invite_event: {
        Args: {
          p_detail?: Json;
          p_invite_id?: string;
          p_step: string;
          p_token?: string;
        };
        Returns: Json;
      };
      log_invite_landing_event: {
        Args: { p_detail?: Json; p_step: string; p_token: string };
        Returns: Json;
      };
      log_location_event: {
        Args: {
          p_accuracy_m?: number;
          p_app_version?: string;
          p_event: string;
          p_lat?: number;
          p_lng?: number;
          p_match_id?: string;
          p_occurred_at?: string;
          p_outcome: string;
          p_source?: string;
        };
        Returns: Json;
      };
      mark_conversation_read: {
        Args: { p_conversation_id: string };
        Returns: Json;
      };
      mark_highlight_seen: {
        Args: { p_highlight_id: string; p_version: number };
        Returns: undefined;
      };
      mark_match_ready: {
        Args: {
          p_confirm_opponent_weight?: boolean;
          p_match_id: string;
          p_opponent_weight_seen?: number;
        };
        Returns: Json;
      };
      mark_match_recording_saved: {
        Args: {
          p_duration_ms: number;
          p_match_id: string;
          p_size_bytes: number;
        };
        Returns: Json;
      };
      mark_practice_match: {
        Args: { p_event: string };
        Returns: {
          practice_match_completed_at: string;
          practice_match_offered_at: string;
        }[];
      };
      mark_public_highlight_seen: {
        Args: { p_highlight_id: string; p_version: number };
        Returns: undefined;
      };
      mark_timekeeper_request_opened: {
        Args: { p_request_id: string };
        Returns: Json;
      };
      match_coming_angles: {
        Args: { p_match_id: string };
        Returns: {
          athlete_id: string;
          bytes_in: boolean;
          kind: string;
          status: string;
          video_id: string;
        }[];
      };
      match_media_tick: { Args: { p_now?: string }; Returns: number };
      match_result_lock_seconds: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      match_sync_tick: {
        Args: { p_limit?: number; p_now?: string };
        Returns: number;
      };
      match_video_upload_grace: {
        Args: { p_transport: string };
        Returns: string;
      };
      merge_finalize: {
        Args: { p_analysis: Json; p_technique_tags: Json; p_video_id: string };
        Returns: string;
      };
      normalize_gym_name: {
        Args: { p_city?: string; p_name: string };
        Returns: string;
      };
      normalize_instagram_handle: { Args: { p: string }; Returns: string };
      notify_chunk_analyze: {
        Args: { p_chunk_id: string };
        Returns: undefined;
      };
      notify_chunk_analyze_async: {
        Args: { p_chunk_id: string };
        Returns: undefined;
      };
      notify_merge_function: {
        Args: { p_video_id: string };
        Returns: undefined;
      };
      opponent_accepts_match_type: {
        Args: {
          p_match_type: Database["public"]["Enums"]["match_type_enum"];
          p_opponent_id: string;
        };
        Returns: boolean;
      };
      ops_recut_late_angle_reels: {
        Args: { p_dry_run?: boolean; p_match_ids: string[]; p_note?: string };
        Returns: Json;
      };
      ops_reprocess_abort: {
        Args: { p_match_id: string; p_reason?: string };
        Returns: Json;
      };
      ops_reprocess_highlights: {
        Args: {
          p_allow_single_angle?: boolean;
          p_dry_run?: boolean;
          p_highlight_ids?: string[];
          p_match_ids?: string[];
          p_mode: string;
          p_note?: string;
        };
        Returns: Json;
      };
      ops_reprocess_revert: { Args: { p_match_id: string }; Returns: Json };
      ops_reprocess_status: { Args: { p_match_ids?: string[] }; Returns: Json };
      ops_rerender_highlights: {
        Args: {
          p_dry_run?: boolean;
          p_highlight_ids?: string[];
          p_limit?: number;
          p_rendered_before: string;
        };
        Returns: Json;
      };
      ops_rerender_highlights_status: {
        Args: { p_rendered_before?: string };
        Returns: Json;
      };
      ops_rerender_start: {
        Args: { p_batch?: number; p_rendered_before: string };
        Returns: Json;
      };
      ops_rerender_stop: { Args: Record<PropertyKey, never>; Returns: Json };
      ops_rerender_tick: { Args: Record<PropertyKey, never>; Returns: Json };
      orphan_sweep_function_url: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      orphaned_storage_object_candidates: {
        Args: { p_claimable?: boolean; p_limit?: number };
        Returns: {
          name: string;
        }[];
      };
      parse_city_label: {
        Args: { p_label: string };
        Returns: {
          city: string;
          country: string;
          region: string;
        }[];
      };
      pause_match: { Args: { p_match_id: string }; Returns: Json };
      pause_match_at: {
        Args: { p_match_id: string; p_tapped_at: string };
        Returns: Json;
      };
      persist_video_chunks_and_finalize_slice: {
        Args: { p_chunks: Json; p_video_id: string };
        Returns: Json;
      };
      playback_backfill_candidates: {
        Args: {
          p_lease_minutes?: number;
          p_limit?: number;
          p_profile?: string;
        };
        Returns: {
          attempts: number;
          created_at: string;
          match_id: string;
          playback_profile: string;
          video_id: string;
        }[];
      };
      playback_current_profile: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      prepare_highlight_share: {
        Args: { p_highlight_id: string };
        Returns: Json;
      };
      preview_new_gym: {
        Args: { p_city_label: string; p_name: string };
        Returns: Json;
      };
      preview_upload_reminders: { Args: { p_now?: string }; Returns: Json };
      prune_cron_job_run_details: {
        Args: { p_keep?: string };
        Returns: number;
      };
      prune_match_media_events: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      prune_match_timekeeper_codes: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      purge_old_location_events: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      put_playback_url_cache: {
        Args: {
          p_expires_at: string;
          p_object_key: string;
          p_signed_url: string;
          p_window_start: string;
        };
        Returns: string;
      };
      random_match: { Args: { p_session_id: string }; Returns: Json };
      reap_stale_video_reservations: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      reap_stuck_analyzing_chunks: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      reap_stuck_highlights: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      reap_stuck_match_plans: { Args: { p_now?: string }; Returns: number };
      reap_stuck_slicing_videos: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      reconcile_match_footage_verdicts: {
        Args: { p_match_ids?: string[] };
        Returns: number;
      };
      reconcile_recent_match_footage_verdicts: {
        Args: { p_limit?: number; p_window?: string };
        Returns: number;
      };
      record_ai_processing_consent: {
        Args: { p_version?: string };
        Returns: string;
      };
      record_invite_attribution: {
        Args: {
          p_code?: string;
          p_first_touch_at?: string;
          p_gateway?: string;
          p_platform?: string;
          p_token?: string;
        };
        Returns: Json;
      };
      record_legal_acceptance: {
        Args: {
          p_accepted_injury_waiver: boolean;
          p_accepted_terms: boolean;
          p_app_version: string;
          p_flow: string;
          p_platform: string;
          p_privacy_version: string;
          p_terms_version: string;
        };
        Returns: Json;
      };
      record_match_result: {
        Args: {
          p_finish_time_seconds?: number;
          p_match_id: string;
          p_result: string;
          p_submission_type_code?: string;
          p_winner_id?: string;
        };
        Returns: Json;
      };
      redispatch_stranded_chunks: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      refresh_invite_code: { Args: { p_invite_id: string }; Returns: Json };
      release_timekeeper_seat: {
        Args: { p_match_id: string; p_reason: string };
        Returns: Json;
      };
      remove_friend: { Args: { p_athlete_id: string }; Returns: Json };
      remove_from_timekeeper_queue: {
        Args: { p_invitee_id: string; p_match_id: string };
        Returns: Json;
      };
      remove_match_timekeeper: { Args: { p_match_id: string }; Returns: Json };
      report_content: {
        Args: {
          p_details?: string;
          p_reason: string;
          p_target_id: string;
          p_target_type: string;
        };
        Returns: string;
      };
      report_match_presence: {
        Args: {
          p_accuracy_m: number;
          p_captured_at?: string;
          p_challenge_id?: string;
          p_context: string;
          p_invite_id?: string;
          p_lat: number;
          p_lng: number;
        };
        Returns: Json;
      };
      request_highlight_clip: {
        Args: { p_match_video_id: string; p_segments: Json };
        Returns: string;
      };
      request_highlight_plan: {
        Args: { p_plan_id: string };
        Returns: undefined;
      };
      request_highlight_render: {
        Args: { p_highlight_id: string };
        Returns: undefined;
      };
      request_match_highlight_plan: {
        Args: { p_plan_id: string };
        Returns: undefined;
      };
      request_match_sync: { Args: { p_match_id: string }; Returns: Json };
      request_pending_video_slices: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      request_playback_backfill: {
        Args: { p_dry_run?: boolean; p_limit?: number; p_profile?: string };
        Returns: Json;
      };
      request_video_slice: { Args: { p_video_id: string }; Returns: undefined };
      resolve_dispute: {
        Args: {
          p_admin_notes?: string;
          p_match_id: string;
          p_resolution: string;
        };
        Returns: Json;
      };
      resolve_gym_id: { Args: { p_gym_id: string }; Returns: string };
      respond_timekeeper_request: {
        Args: { p_accept: boolean; p_request_id: string };
        Returns: Json;
      };
      result_edit_rerender_tick: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      resume_match: { Args: { p_match_id: string }; Returns: Json };
      retry_failed_chunks: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      retry_highlight_render: {
        Args: { p_highlight_id: string };
        Returns: string;
      };
      revoke_invite: { Args: { p_invite_id: string }; Returns: Json };
      reweigh_for_match: {
        Args: { p_match_id: string; p_weight: number };
        Returns: Json;
      };
      rollback_multi_angle_to_per_video: {
        Args: { p_since?: string };
        Returns: Json;
      };
      scrub_presence_coordinates: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      search_gyms: {
        Args: {
          p_city?: string;
          p_limit?: number;
          p_listed_only?: boolean;
          p_query: string;
        };
        Returns: {
          city: string;
          city_label: string;
          country: string;
          id: string;
          instagram_handle: string;
          is_listed: boolean;
          is_mine: boolean;
          name: string;
          region: string;
          score: number;
          tier: string;
        }[];
      };
      search_timekeeper_candidates: {
        Args: { p_match_id: string; p_query: string };
        Returns: Json;
      };
      send_friend_request: { Args: { p_athlete_id: string }; Returns: Json };
      set_active_avatar: { Args: { p_avatar_id: string }; Returns: Json };
      set_athlete_role: {
        Args: {
          p_athlete_id: string;
          p_role: Database["public"]["Enums"]["athlete_role"];
        };
        Returns: undefined;
      };
      set_challenge_timekeeper_picks: {
        Args: { p_challenge_id: string; p_invitee_ids: string[] };
        Returns: Json;
      };
      set_default_still: { Args: { p_still_url: string }; Returns: string };
      set_gym_instagram_handle: {
        Args: { p_gym_id: string; p_handle: string };
        Returns: Json;
      };
      set_highlight_failed: {
        Args: {
          p_error_message?: string;
          p_expected_claimed_at: string;
          p_highlight_id: string;
        };
        Returns: undefined;
      };
      set_highlight_plan_failed: {
        Args: {
          p_error_message: string;
          p_expected_claimed_at: string;
          p_plan_id: string;
        };
        Returns: undefined;
      };
      set_highlight_plan_ready: {
        Args: {
          p_expected_claimed_at: string;
          p_invalid_moment_count: number;
          p_latency_ms: number;
          p_model: string;
          p_plan_id: string;
          p_prompt_version: string;
          p_result: Json;
          p_selections: Json;
          p_source_duration_s: number;
          p_usage: Json;
        };
        Returns: Json;
      };
      set_highlight_ready: {
        Args: {
          p_duration_s?: number;
          p_expected_claimed_at: string;
          p_expected_storage_path: string;
          p_highlight_id: string;
          p_poster_path?: string;
        };
        Returns: undefined;
      };
      set_match_analysis: {
        Args: {
          p_match_id: string;
          p_model?: string;
          p_payload: Json;
          p_prompt_version?: string;
          p_source_plan_id?: string;
          p_usage?: Json;
        };
        Returns: Json;
      };
      set_match_highlight_plan_failed: {
        Args: {
          p_error_message: string;
          p_expected_claimed_at: string;
          p_plan_id: string;
        };
        Returns: undefined;
      };
      set_match_highlight_plan_ready: {
        Args: {
          p_analysis: Json;
          p_expected_claimed_at: string;
          p_invalid_moment_count: number;
          p_latency_ms: number;
          p_model: string;
          p_plan_id: string;
          p_prompt_version: string;
          p_result: Json;
          p_selections: Json;
          p_timeline_duration_ms: number;
          p_usage: Json;
        };
        Returns: Json;
      };
      set_match_primary_video: {
        Args: { p_match_id: string; p_primary_id: string };
        Returns: Json;
      };
      set_match_recording_intent: {
        Args: { p_intends: boolean; p_match_id: string };
        Returns: Json;
      };
      set_match_video_normalized_path: {
        Args: { p_normalized_path: string; p_video_id: string };
        Returns: undefined;
      };
      set_match_video_playback_renditions: {
        Args: {
          p_expected_storage_path: string;
          p_normalized_path: string;
          p_playback_360_path: string;
          p_profile: string;
          p_video_id: string;
        };
        Returns: Json;
      };
      set_match_video_sync: {
        Args: {
          p_confidence: number;
          p_expected_primary_id?: string;
          p_expected_storage_path?: string;
          p_offset_ms: number;
          p_source: string;
          p_video_id: string;
        };
        Returns: Json;
      };
      set_match_video_thumbnail_url: {
        Args: {
          p_duration_seconds?: number;
          p_expected_storage_path?: string;
          p_thumbnail_height?: number;
          p_thumbnail_url: string;
          p_thumbnail_width?: number;
          p_video_id: string;
        };
        Returns: undefined;
      };
      set_my_home_gym: {
        Args: {
          p_city_label?: string;
          p_gym_id?: string;
          p_instagram?: string;
          p_mode: string;
          p_name?: string;
          p_staff_claim?: boolean;
        };
        Returns: Json;
      };
      staff_link_approve: {
        Args: { p_confirm_version: number; p_request_id: string };
        Returns: Json;
      };
      staff_link_deny: {
        Args: { p_not_me: boolean; p_request_id: string };
        Returns: Json;
      };
      staff_link_lookup: { Args: { p_code: string }; Returns: Json };
      staff_link_revoke: { Args: { p_link_id: string }; Returns: Json };
      staff_link_revoke_all: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      staff_link_status: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      start_invite_booking: { Args: { p_challenge_id: string }; Returns: Json };
      start_match: { Args: { p_match_id: string }; Returns: Json };
      start_match_from_challenge: {
        Args: { p_challenge_id: string };
        Returns: Json;
      };
      submit_highlight_feedback: {
        Args: {
          p_chips?: string[];
          p_free_text?: string;
          p_highlight_id: string;
          p_rating?: number;
        };
        Returns: string;
      };
      swap_match_timekeeper: { Args: { p_match_id: string }; Returns: Json };
      sweep_match_video_pushes: {
        Args: { p_limit?: number; p_now?: string };
        Returns: number;
      };
      sweep_upload_reminders: {
        Args: { p_limit?: number; p_now?: string };
        Returns: number;
      };
      tick_timekeeper_match: { Args: { p_match_id: string }; Returns: Json };
      timekeeper_mode_tick: { Args: Record<PropertyKey, never>; Returns: Json };
      toggle_scoutable: { Args: { p_scoutable: boolean }; Returns: boolean };
      touch_match_timekeeper: {
        Args: {
          p_backgrounded?: boolean;
          p_camera_ready?: boolean;
          p_match_id: string;
        };
        Returns: Json;
      };
      touch_match_video_upload: {
        Args: {
          p_bytes_confirmed: number;
          p_bytes_total?: number;
          p_transport?: string;
          p_video_id: string;
        };
        Returns: Json;
      };
      unblock_athlete: { Args: { p_athlete_id: string }; Returns: undefined };
      validate_highlight_segments: {
        Args: { p_segments: Json; p_source_duration_s: number };
        Returns: number;
      };
      validate_highlight_segments_v2: {
        Args: { p_segments: Json; p_sources: Json };
        Returns: number;
      };
    };
    Enums: {
      athlete_role: "athlete" | "bot" | "admin";
      conversation_type_enum: "direct" | "gym";
      match_result_enum: "submission" | "draw";
      match_type_enum: "ranked" | "casual";
      message_type_enum: "user" | "system";
      participant_outcome_enum: "win" | "loss" | "draw";
      participant_role_enum: "competitor" | "referee";
      platform_role: "member" | "admin" | "founder";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      athlete_role: ["athlete", "bot", "admin"],
      conversation_type_enum: ["direct", "gym"],
      match_result_enum: ["submission", "draw"],
      match_type_enum: ["ranked", "casual"],
      message_type_enum: ["user", "system"],
      participant_outcome_enum: ["win", "loss", "draw"],
      participant_role_enum: ["competitor", "referee"],
      platform_role: ["member", "admin", "founder"],
    },
  },
} as const;
