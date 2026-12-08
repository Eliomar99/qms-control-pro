
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_findings": {
                  Row: {
                    "audit_id": string,"clause": string | null,"created_at": string,"created_by": string | null,"description": string,"evidence": string | null,"finding_type": Database["public"]['Enums']["audit_finding_type"],"id": string,"non_conformity_id": string | null,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audit_id": string,"clause"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"evidence"?: string | null,"finding_type": Database["public"]['Enums']["audit_finding_type"],"id"?: string,"non_conformity_id"?: string | null,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "audit_id"?: string,"clause"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"evidence"?: string | null,"finding_type"?: Database["public"]['Enums']["audit_finding_type"],"id"?: string,"non_conformity_id"?: string | null,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_findings_audit_id_organization_id_fkey"
      columns: ["audit_id","organization_id"]
isOneToOne: false
      referencedRelation: "quality_audits"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "audit_findings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_findings_non_conformity_id_organization_id_fkey"
      columns: ["non_conformity_id","organization_id"]
isOneToOne: false
      referencedRelation: "non_conformities"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_email": string | null,"actor_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": number,"ip_address": string | null,"metadata": NonNullable<Json>,"new_data": Json | null,"old_data": Json | null,"organization_id": string | null,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string | null,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: never,"ip_address"?: string | null,"metadata"?: NonNullable<Json>,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"user_agent"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string | null,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"ip_address"?: string | null,"metadata"?: NonNullable<Json>,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string | null,"user_agent"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"checklist_template_items": {
                  Row: {
                    "created_at": string,"criterion": string | null,"description": string,"id": string,"organization_id": string,"position": number,"template_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"criterion"?: string | null,"description": string,"id"?: string,"organization_id": string,"position"?: number,"template_id": string
                  }
                  Update: {
                    "created_at"?: string,"criterion"?: string | null,"description"?: string,"id"?: string,"organization_id"?: string,"position"?: number,"template_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checklist_template_items_template_id_organization_id_fkey"
      columns: ["template_id","organization_id"]
isOneToOne: false
      referencedRelation: "checklist_templates"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"checklist_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"inspection_type": string | null,"is_active": boolean,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"inspection_type"?: string | null,"is_active"?: boolean,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"inspection_type"?: string | null,"is_active"?: boolean,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checklist_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checklist_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"document_revisions": {
                  Row: {
                    "change_summary": string,"checksum_sha256": string | null,"created_at": string,"created_by": string | null,"document_id": string,"file_name": string | null,"file_size_bytes": number | null,"id": string,"mime_type": string | null,"organization_id": string,"review_notes": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"revision_number": number,"status": Database["public"]['Enums']["revision_status"],"storage_path": string | null,"submitted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_summary": string,"checksum_sha256"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_id": string,"file_name"?: string | null,"file_size_bytes"?: number | null,"id"?: string,"mime_type"?: string | null,"organization_id": string,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"revision_number"?: number,"status"?: Database["public"]['Enums']["revision_status"],"storage_path"?: string | null,"submitted_at"?: string | null
                  }
                  Update: {
                    "change_summary"?: string,"checksum_sha256"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_id"?: string,"file_name"?: string | null,"file_size_bytes"?: number | null,"id"?: string,"mime_type"?: string | null,"organization_id"?: string,"review_notes"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"revision_number"?: number,"status"?: Database["public"]['Enums']["revision_status"],"storage_path"?: string | null,"submitted_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_revisions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_revisions_document_id_organization_id_fkey"
      columns: ["document_id","organization_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "document_revisions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_revisions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"current_revision_id": string | null,"description": string | null,"document_type": string,"id": string,"organization_id": string,"project_id": string | null,"status": Database["public"]['Enums']["document_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"current_revision_id"?: string | null,"description"?: string | null,"document_type"?: string,"id"?: string,"organization_id": string,"project_id"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"current_revision_id"?: string | null,"description"?: string | null,"document_type"?: string,"id"?: string,"organization_id"?: string,"project_id"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_current_revision_fk"
      columns: ["current_revision_id","id"]
isOneToOne: false
      referencedRelation: "document_revisions"
      referencedColumns: ["id","document_id"]
    },{
      foreignKeyName: "documents_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_project_id_organization_id_fkey"
      columns: ["project_id","organization_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"evidence_files": {
                  Row: {
                    "audit_finding_id": string | null,"caption": string | null,"checksum_sha256": string | null,"created_at": string,"file_name": string,"file_size_bytes": number,"id": string,"inspection_item_id": string | null,"mime_type": string,"non_conformity_id": string | null,"organization_id": string,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audit_finding_id"?: string | null,"caption"?: string | null,"checksum_sha256"?: string | null,"created_at"?: string,"file_name": string,"file_size_bytes"?: number,"id"?: string,"inspection_item_id"?: string | null,"mime_type"?: string,"non_conformity_id"?: string | null,"organization_id": string,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "audit_finding_id"?: string | null,"caption"?: string | null,"checksum_sha256"?: string | null,"created_at"?: string,"file_name"?: string,"file_size_bytes"?: number,"id"?: string,"inspection_item_id"?: string | null,"mime_type"?: string,"non_conformity_id"?: string | null,"organization_id"?: string,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "evidence_files_audit_finding_id_organization_id_fkey"
      columns: ["audit_finding_id","organization_id"]
isOneToOne: false
      referencedRelation: "audit_findings"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "evidence_files_inspection_item_id_organization_id_fkey"
      columns: ["inspection_item_id","organization_id"]
isOneToOne: false
      referencedRelation: "inspection_items"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "evidence_files_non_conformity_id_organization_id_fkey"
      columns: ["non_conformity_id","organization_id"]
isOneToOne: false
      referencedRelation: "non_conformities"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "evidence_files_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_items": {
                  Row: {
                    "created_at": string,"criterion": string | null,"description": string,"id": string,"inspection_id": string,"non_conformity_id": string | null,"notes": string | null,"organization_id": string,"position": number,"result": Database["public"]['Enums']["inspection_item_result"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"criterion"?: string | null,"description": string,"id"?: string,"inspection_id": string,"non_conformity_id"?: string | null,"notes"?: string | null,"organization_id": string,"position"?: number,"result"?: Database["public"]['Enums']["inspection_item_result"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"criterion"?: string | null,"description"?: string,"id"?: string,"inspection_id"?: string,"non_conformity_id"?: string | null,"notes"?: string | null,"organization_id"?: string,"position"?: number,"result"?: Database["public"]['Enums']["inspection_item_result"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_items_inspection_id_organization_id_fkey"
      columns: ["inspection_id","organization_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "inspection_items_non_conformity_id_organization_id_fkey"
      columns: ["non_conformity_id","organization_id"]
isOneToOne: false
      referencedRelation: "non_conformities"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"inspections": {
                  Row: {
                    "code": string,"completed_at": string | null,"conclusion": string | null,"created_at": string,"created_by": string | null,"id": string,"inspection_type": string,"inspector_id": string | null,"notes": string | null,"organization_id": string,"project_id": string,"result": Database["public"]['Enums']["inspection_result"] | null,"scheduled_date": string,"started_at": string | null,"status": Database["public"]['Enums']["inspection_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"completed_at"?: string | null,"conclusion"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_type"?: string,"inspector_id"?: string | null,"notes"?: string | null,"organization_id": string,"project_id": string,"result"?: Database["public"]['Enums']["inspection_result"] | null,"scheduled_date": string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["inspection_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"completed_at"?: string | null,"conclusion"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_type"?: string,"inspector_id"?: string | null,"notes"?: string | null,"organization_id"?: string,"project_id"?: string,"result"?: Database["public"]['Enums']["inspection_result"] | null,"scheduled_date"?: string,"started_at"?: string | null,"status"?: Database["public"]['Enums']["inspection_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspections_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspections_inspector_id_fkey"
      columns: ["inspector_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspections_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspections_project_id_organization_id_fkey"
      columns: ["project_id","organization_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"revoked_at": string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"revoked_at"?: string | null,"role": Database["public"]['Enums']["org_role"],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["org_role"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"invited_by": string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["membership_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"non_conformities": {
                  Row: {
                    "audit_id": string | null,"closed_at": string | null,"closed_by": string | null,"code": string,"corrective_action": string | null,"created_at": string,"created_by": string | null,"description": string,"detected_at": string,"document_id": string | null,"due_date": string | null,"id": string,"immediate_action": string | null,"inspection_id": string | null,"organization_id": string,"origin": Database["public"]['Enums']["nc_origin"],"project_id": string | null,"responsible_id": string | null,"root_cause": string | null,"severity": Database["public"]['Enums']["nc_severity"],"status": Database["public"]['Enums']["nc_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audit_id"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"code"?: string,"corrective_action"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"detected_at"?: string,"document_id"?: string | null,"due_date"?: string | null,"id"?: string,"immediate_action"?: string | null,"inspection_id"?: string | null,"organization_id": string,"origin"?: Database["public"]['Enums']["nc_origin"],"project_id"?: string | null,"responsible_id"?: string | null,"root_cause"?: string | null,"severity"?: Database["public"]['Enums']["nc_severity"],"status"?: Database["public"]['Enums']["nc_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "audit_id"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"code"?: string,"corrective_action"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"detected_at"?: string,"document_id"?: string | null,"due_date"?: string | null,"id"?: string,"immediate_action"?: string | null,"inspection_id"?: string | null,"organization_id"?: string,"origin"?: Database["public"]['Enums']["nc_origin"],"project_id"?: string | null,"responsible_id"?: string | null,"root_cause"?: string | null,"severity"?: Database["public"]['Enums']["nc_severity"],"status"?: Database["public"]['Enums']["nc_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "non_conformities_audit_id_organization_id_fkey"
      columns: ["audit_id","organization_id"]
isOneToOne: false
      referencedRelation: "quality_audits"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "non_conformities_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "non_conformities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "non_conformities_document_id_organization_id_fkey"
      columns: ["document_id","organization_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "non_conformities_inspection_id_organization_id_fkey"
      columns: ["inspection_id","organization_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "non_conformities_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "non_conformities_project_id_organization_id_fkey"
      columns: ["project_id","organization_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "non_conformities_responsible_id_fkey"
      columns: ["responsible_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"non_conformity_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_status": Database["public"]['Enums']["nc_status"] | null,"id": number,"non_conformity_id": string,"notes": string | null,"organization_id": string,"to_status": Database["public"]['Enums']["nc_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["nc_status"] | null,"id"?: never,"non_conformity_id": string,"notes"?: string | null,"organization_id": string,"to_status": Database["public"]['Enums']["nc_status"]
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["nc_status"] | null,"id"?: never,"non_conformity_id"?: string,"notes"?: string | null,"organization_id"?: string,"to_status"?: Database["public"]['Enums']["nc_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "non_conformity_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "non_conformity_events_non_conformity_id_organization_id_fkey"
      columns: ["non_conformity_id","organization_id"]
isOneToOne: false
      referencedRelation: "non_conformities"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"link": string | null,"organization_id": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"organization_id"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"organization_id"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "address_line": string | null,"city": string | null,"country": string,"created_at": string,"created_by": string | null,"email": string | null,"id": string,"legal_name": string | null,"logo_path": string | null,"name": string,"phone": string | null,"postal_code": string | null,"segment": Database["public"]['Enums']["organization_segment"],"slug": string,"state": string | null,"tax_id": string | null,"timezone": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line"?: string | null,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name": string,"phone"?: string | null,"postal_code"?: string | null,"segment"?: Database["public"]['Enums']["organization_segment"],"slug": string,"state"?: string | null,"tax_id"?: string | null,"timezone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address_line"?: string | null,"city"?: string | null,"country"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"legal_name"?: string | null,"logo_path"?: string | null,"name"?: string,"phone"?: string | null,"postal_code"?: string | null,"segment"?: Database["public"]['Enums']["organization_segment"],"slug"?: string,"state"?: string | null,"tax_id"?: string | null,"timezone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "description": string,"key": string,"module": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"key": string,"module": string
                  }
                  Update: {
                    "description"?: string,"key"?: string,"module"?: string
                  }
                  Relationships: [
                    
                  ]
                },"plans": {
                  Row: {
                    "billing_interval": string,"code": string,"created_at": string,"currency": string,"description": string | null,"features": NonNullable<Json>,"id": string,"is_active": boolean,"max_projects": number | null,"max_storage_mb": number | null,"max_users": number | null,"name": string,"price_cents": number,"sort_order": number,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_interval"?: string,"code": string,"created_at"?: string,"currency"?: string,"description"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"max_projects"?: number | null,"max_storage_mb"?: number | null,"max_users"?: number | null,"name": string,"price_cents": number,"sort_order"?: number,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "billing_interval"?: string,"code"?: string,"created_at"?: string,"currency"?: string,"description"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"max_projects"?: number | null,"max_storage_mb"?: number | null,"max_users"?: number | null,"name"?: string,"price_cents"?: number,"sort_order"?: number,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"job_title": string | null,"last_organization_id": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"job_title"?: string | null,"last_organization_id"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"job_title"?: string | null,"last_organization_id"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_organization_fk"
      columns: ["last_organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "city": string | null,"client_name": string | null,"code": string,"created_at": string,"created_by": string | null,"description": string | null,"end_date": string | null,"id": string,"location": string | null,"manager_id": string | null,"name": string,"organization_id": string,"start_date": string | null,"state": string | null,"status": Database["public"]['Enums']["project_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"client_name"?: string | null,"code": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"id"?: string,"location"?: string | null,"manager_id"?: string | null,"name": string,"organization_id": string,"start_date"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string
                  }
                  Update: {
                    "city"?: string | null,"client_name"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"end_date"?: string | null,"id"?: string,"location"?: string | null,"manager_id"?: string | null,"name"?: string,"organization_id"?: string,"start_date"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"quality_audits": {
                  Row: {
                    "audit_type": Database["public"]['Enums']["quality_audit_type"],"code": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"id": string,"lead_auditor_id": string | null,"organization_id": string,"planned_date": string,"project_id": string | null,"scope": string,"standard": string | null,"started_at": string | null,"status": Database["public"]['Enums']["quality_audit_status"],"summary": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audit_type"?: Database["public"]['Enums']["quality_audit_type"],"code"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lead_auditor_id"?: string | null,"organization_id": string,"planned_date": string,"project_id"?: string | null,"scope": string,"standard"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["quality_audit_status"],"summary"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "audit_type"?: Database["public"]['Enums']["quality_audit_type"],"code"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lead_auditor_id"?: string | null,"organization_id"?: string,"planned_date"?: string,"project_id"?: string | null,"scope"?: string,"standard"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["quality_audit_status"],"summary"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quality_audits_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quality_audits_lead_auditor_id_fkey"
      columns: ["lead_auditor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quality_audits_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quality_audits_project_id_organization_id_fkey"
      columns: ["project_id","organization_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission": string,"role": Database["public"]['Enums']["org_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "permission": string,"role": Database["public"]['Enums']["org_role"]
                  }
                  Update: {
                    "permission"?: string,"role"?: Database["public"]['Enums']["org_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_fkey"
      columns: ["permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "cancel_at_period_end": boolean,"created_at": string,"current_period_end": string | null,"current_period_start": string | null,"id": string,"organization_id": string,"plan_id": string,"provider": string | null,"provider_customer_id": string | null,"provider_subscription_id": string | null,"status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_at_period_end"?: boolean,"created_at"?: string,"current_period_end"?: string | null,"current_period_start"?: string | null,"id"?: string,"organization_id": string,"plan_id": string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cancel_at_period_end"?: boolean,"created_at"?: string,"current_period_end"?: string | null,"current_period_start"?: string | null,"id"?: string,"organization_id"?: string,"plan_id"?: string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"apply_checklist_template":
{ Args: { "p_inspection_id": string,"p_template_id": string }; Returns: number
                           },
"cancel_document_revision":
{ Args: { "p_reason": string,"p_revision_id": string }; Returns: undefined
                           },
"cancel_inspection":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"cancel_quality_audit":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"complete_inspection":
{ Args: { "p_conclusion"?: string,"p_id": string }; Returns: Json
                           },
"complete_quality_audit":
{ Args: { "p_id": string,"p_summary": string }; Returns: Json
                           },
"create_invitation":
{ Args: { "p_email": string,"p_org": string,"p_role": Database["public"]['Enums']["org_role"] }; Returns: {
              "expires_at": string,"invitation_id": string,"token": string
            }[]
                           },
"create_organization":
{ Args: { "p_city"?: string,"p_email"?: string,"p_legal_name"?: string,"p_name": string,"p_phone"?: string,"p_segment"?: Database["public"]['Enums']["organization_segment"],"p_state"?: string,"p_tax_id"?: string }; Returns: string
                           },
"get_dashboard_metrics":
{ Args: { "p_org": string }; Returns: Json
                           },
"get_invitation_preview":
{ Args: { "p_token": string }; Returns: {
              "email": string,"expires_at": string,"organization_name": string,"role": Database["public"]['Enums']["org_role"],"status": string
            }[]
                           },
"get_my_permissions":
{ Args: { "p_org": string }; Returns: (string)[]
                           },
"get_storage_usage":
{ Args: { "p_org": string }; Returns: Json
                           },
"global_search":
{ Args: { "p_org": string,"p_query": string }; Returns: {
              "href": string,"id": string,"kind": string,"subtitle": string,"title": string
            }[]
                           },
"leave_organization":
{ Args: { "p_org": string }; Returns: undefined
                           },
"log_app_event":
{ Args: { "p_action": string,"p_metadata"?: Json,"p_org": string }; Returns: undefined
                           },
"log_document_download":
{ Args: { "p_revision_id": string }; Returns: undefined
                           },
"log_report_generated":
{ Args: { "p_entity": string,"p_id": string,"p_org": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_membership_id": string }; Returns: undefined
                           },
"review_document_revision":
{ Args: { "p_approve": boolean,"p_notes"?: string,"p_revision_id": string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"set_document_obsolete":
{ Args: { "p_document_id": string,"p_reason": string }; Returns: undefined
                           },
"set_member_status":
{ Args: { "p_membership_id": string,"p_status": Database["public"]['Enums']["membership_status"] }; Returns: undefined
                           },
"start_inspection":
{ Args: { "p_id": string }; Returns: undefined
                           },
"start_quality_audit":
{ Args: { "p_id": string }; Returns: undefined
                           },
"submit_revision_for_review":
{ Args: { "p_revision_id": string }; Returns: undefined
                           },
"transition_non_conformity":
{ Args: { "p_id": string,"p_notes"?: string,"p_to": Database["public"]['Enums']["nc_status"] }; Returns: undefined
                           },
"update_member_role":
{ Args: { "p_membership_id": string,"p_role": Database["public"]['Enums']["org_role"] }; Returns: undefined
                           }
          }
          Enums: {
            "audit_finding_type": "major_nc"|"minor_nc"|"observation"|"opportunity","document_status": "draft"|"in_review"|"approved"|"rejected"|"obsolete","inspection_item_result": "pending"|"conforming"|"nonconforming"|"not_applicable","inspection_result": "approved"|"rejected","inspection_status": "scheduled"|"in_progress"|"completed"|"canceled","membership_status": "active"|"suspended","nc_origin": "inspection"|"audit"|"internal"|"customer_complaint"|"supplier"|"other","nc_severity": "minor"|"major"|"critical","nc_status": "open"|"analysis"|"action_plan"|"verification"|"closed"|"canceled","org_role": "owner"|"admin"|"quality_manager"|"editor"|"viewer","organization_segment": "construction"|"industry"|"engineering"|"energy"|"other","project_status": "planning"|"active"|"paused"|"completed"|"canceled","quality_audit_status": "planned"|"in_progress"|"completed"|"canceled","quality_audit_type": "internal"|"supplier"|"certification"|"client","revision_status": "draft"|"in_review"|"approved"|"rejected"|"superseded"|"canceled","subscription_status": "trialing"|"active"|"past_due"|"canceled"|"incomplete"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "audit_finding_type": ["major_nc", "minor_nc", "observation", "opportunity"],"document_status": ["draft", "in_review", "approved", "rejected", "obsolete"],"inspection_item_result": ["pending", "conforming", "nonconforming", "not_applicable"],"inspection_result": ["approved", "rejected"],"inspection_status": ["scheduled", "in_progress", "completed", "canceled"],"membership_status": ["active", "suspended"],"nc_origin": ["inspection", "audit", "internal", "customer_complaint", "supplier", "other"],"nc_severity": ["minor", "major", "critical"],"nc_status": ["open", "analysis", "action_plan", "verification", "closed", "canceled"],"org_role": ["owner", "admin", "quality_manager", "editor", "viewer"],"organization_segment": ["construction", "industry", "engineering", "energy", "other"],"project_status": ["planning", "active", "paused", "completed", "canceled"],"quality_audit_status": ["planned", "in_progress", "completed", "canceled"],"quality_audit_type": ["internal", "supplier", "certification", "client"],"revision_status": ["draft", "in_review", "approved", "rejected", "superseded", "canceled"],"subscription_status": ["trialing", "active", "past_due", "canceled", "incomplete"]
          }
        }
} as const
