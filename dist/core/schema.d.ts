import { z } from "zod";
export declare const TaskSchema: z.ZodObject<{
    id: z.ZodString;
    description: z.ZodString;
    created_by: z.ZodString;
    created_at: z.ZodISODateTime;
    status: z.ZodEnum<{
        active: "active";
        done: "done";
    }>;
}, z.core.$strip>;
export type Task = z.infer<typeof TaskSchema>;
export declare const FileChangeSchema: z.ZodObject<{
    path: z.ZodString;
    summary: z.ZodString;
    updated_at: z.ZodISODateTime;
}, z.core.$strip>;
export type FileChange = z.infer<typeof FileChangeSchema>;
export declare const WorkerSchema: z.ZodObject<{
    name: z.ZodString;
    session_id: z.ZodString;
    machine: z.ZodString;
    task_id: z.ZodNullable<z.ZodString>;
    joined_at: z.ZodISODateTime;
    last_heartbeat: z.ZodISODateTime;
    status: z.ZodEnum<{
        disconnected: "disconnected";
        idle: "idle";
        working: "working";
    }>;
    files_touched: z.ZodArray<z.ZodObject<{
        path: z.ZodString;
        summary: z.ZodString;
        updated_at: z.ZodISODateTime;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type Worker = z.infer<typeof WorkerSchema>;
export declare const SessionSchema: z.ZodObject<{
    session_id: z.ZodString;
    name: z.ZodString;
    task_id: z.ZodString;
    daemon_pid: z.ZodNullable<z.ZodNumber>;
    created_at: z.ZodISODateTime;
}, z.core.$strip>;
export type Session = z.infer<typeof SessionSchema>;
export interface Conflict {
    file: string;
    workers: string[];
}
