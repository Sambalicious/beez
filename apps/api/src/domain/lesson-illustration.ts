export interface LessonIllustrationNode {
  id: string;
  label: string;
  detail: string;
}

export interface LessonIllustrationEdge {
  from: string;
  to: string;
  label: string;
}

export interface LessonIllustrationSpec {
  title: string;
  subtitle: string;
  layout: 'flow' | 'hub';
  nodes: LessonIllustrationNode[];
  edges: LessonIllustrationEdge[];
  caption: string;
}

export interface LessonIllustrationSourcePlan {
  title: string;
  subtitle: string;
  callout: string;
  concepts: ReadonlyArray<{ heading: string; brief: string }>;
}
