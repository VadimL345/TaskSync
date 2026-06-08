import mongoose, { Document, Schema } from 'mongoose';

export interface ICommit {
  id: string;
  message: string;
  author: string;
  url: string;
  timestamp: string;
}

export interface ILinkedPR {
  prId: string;
  title: string;
  url: string;
  state: 'open' | 'merged' | 'closed';
  provider: 'github' | 'gitlab';
}

export interface ILinkedBranch {
  name: string;
  repoFullName: string;
  provider: 'github' | 'gitlab';
}

export interface ITask extends Document {
  taskId: string;
  title: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  workspace?: mongoose.Types.ObjectId;
  assignedTo?: mongoose.Types.ObjectId;
  dueDate?: Date;
  labels?: string[];
  estimatedHours?: number;
  externalLink?: string;
  branchName?: string;
  commits?: ICommit[];
  linkedPRs?: ILinkedPR[];
  linkedBranches?: ILinkedBranch[];
  repositorySource?: 'github' | 'gitlab';
  createdAt: Date;
  updatedAt: Date;
}

const CommitSchema = new Schema<ICommit>(
  {
    id:        { type: String, required: true },
    message:   { type: String, required: true },
    author:    { type: String, required: true },
    url:       { type: String },
    timestamp: { type: String },
  },
  { _id: false }
);

const LinkedPRSchema = new Schema<ILinkedPR>(
  {
    prId:     { type: String, required: true },
    title:    { type: String, required: true },
    url:      { type: String },
    state:    { type: String, enum: ['open', 'merged', 'closed'], default: 'open' },
    provider: { type: String, enum: ['github', 'gitlab'], required: true },
  },
  { _id: false }
);

const LinkedBranchSchema = new Schema<ILinkedBranch>(
  {
    name:         { type: String, required: true },
    repoFullName: { type: String, required: true },
    provider:     { type: String, enum: ['github', 'gitlab'], required: true },
  },
  { _id: false }
);

const TaskSchema = new Schema<ITask>(
  {
    taskId: { type: String, required: true },
    title:  { type: String, required: true },
    description: { type: String },
    status: { type: String, enum: ['todo', 'in-progress', 'done'], default: 'todo' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    dueDate: { type: Date },
    labels:  { type: [String], default: [] },
    estimatedHours: { type: Number, min: 0 },
    externalLink: { type: String },
    branchName:   { type: String },
    repositorySource: { type: String, enum: ['github', 'gitlab'] },
    commits:       { type: [CommitSchema], default: [] },
    linkedPRs:     { type: [LinkedPRSchema], default: [] },
    linkedBranches: { type: [LinkedBranchSchema], default: [] },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    workspace:  { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', index: true },
  },
  { timestamps: true }
);

TaskSchema.index({ workspace: 1, taskId: 1 }, { unique: true });

export default mongoose.model<ITask>('Task', TaskSchema);
