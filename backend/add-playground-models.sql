-- Add playground models for CV-T153
CREATE TYPE "public"."playground_project_status" AS ENUM('idea', 'active', 'completed', 'archived');
CREATE TYPE "public"."playground_task_status" AS ENUM('todo', 'in_progress', 'review', 'done');

CREATE TABLE "playground_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"status" "playground_project_status" DEFAULT 'idea' NOT NULL,
	"repo_url" varchar(500),
	"demo_url" varchar(500),
	"tech_stack" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "playground_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(500) NOT NULL,
	"description" text,
	"status" "playground_task_status" DEFAULT 'todo' NOT NULL,
	"agent_id" varchar(50),
	"project_id" uuid,
	"deadline" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "playground_tasks" ADD CONSTRAINT "playground_tasks_project_id_playground_projects_id_fk" 
  FOREIGN KEY ("project_id") REFERENCES "public"."playground_projects"("id") ON DELETE no action ON UPDATE no action;
