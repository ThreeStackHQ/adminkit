CREATE TYPE "public"."playground_doc_type" AS ENUM('meeting_notes', 'research', 'prd', 'architecture', 'other');--> statement-breakpoint
CREATE TABLE "playground_docs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" varchar(500) NOT NULL,
	"content" text,
	"doc_type" "playground_doc_type" DEFAULT 'other' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "playground_docs" ADD CONSTRAINT "playground_docs_project_id_playground_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."playground_projects"("id") ON DELETE cascade ON UPDATE no action;