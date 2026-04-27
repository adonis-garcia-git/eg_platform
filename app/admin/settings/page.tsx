"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function SettingsPage() {
  const course = useQuery(api.courses.getActive);
  const updateSettings = useMutation(api.courses.updateSettings);
  const invalidateCache = useMutation(api.cache.clearByCourse);
  const reprocessCourse = useAction(api.ingest.reprocessCourse);

  const [systemPrompt, setSystemPrompt] = useState("");
  const [topK, setTopK] = useState(8);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.7);
  const [maxQueriesPerDay, setMaxQueriesPerDay] = useState(50);
  const [answerModel, setAnswerModel] = useState("");
  const [utilityModel, setUtilityModel] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  // Sync local state from course settings
  const courseId = course?._id;
  useEffect(() => {
    if (course) {
      setSystemPrompt(course.settings.systemPrompt);
      setTopK(course.settings.topK);
      setSimilarityThreshold(course.settings.similarityThreshold);
      setMaxQueriesPerDay(course.settings.maxQueriesPerDay);
      setAnswerModel(course.settings.answerModel ?? "");
      setUtilityModel(course.settings.utilityModel ?? "");
      setIsDirty(false);
    }
    // Only re-sync when course identity changes, not on every reactive update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  // Loading
  if (course === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }

  // No active course
  if (course === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-medium">No Active Course</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Create an active course in the Convex dashboard to configure settings.
        </p>
      </div>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettings({
        courseId: course._id,
        settings: {
          systemPrompt,
          topK,
          similarityThreshold,
          maxQueriesPerDay,
          embeddingModel: course.settings.embeddingModel,
          embeddingDimensions: course.settings.embeddingDimensions,
          answerModel: answerModel.trim() || undefined,
          utilityModel: utilityModel.trim() || undefined,
        },
      });
      setIsDirty(false);
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      await invalidateCache({ courseId: course._id });
      toast.success("Semantic cache cleared");
    } catch {
      toast.error("Failed to clear cache");
    } finally {
      setClearingCache(false);
    }
  };

  const handleReembed = async () => {
    try {
      await reprocessCourse({ courseId: course._id });
      toast.success("Re-embedding started");
    } catch {
      toast.error("Failed to start re-embedding");
    }
  };

  const markDirty = () => setIsDirty(true);

  const isReembedding = course.reembedStatus === "running";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Configure {course.name} ({course.code})
        </p>
      </div>

      {/* Course Info */}
      <Card>
        <CardHeader>
          <CardTitle>Course Info</CardTitle>
          <CardDescription>Read-only course details</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label className="text-muted-foreground text-xs">Name</Label>
            <p className="text-sm font-medium">{course.name}</p>
          </div>
          <div>
            <Label className="text-muted-foreground text-xs">Code</Label>
            <p className="text-sm font-medium">{course.code}</p>
          </div>
          <div>
            <Label className="text-muted-foreground text-xs">Semester</Label>
            <p className="text-sm font-medium">{course.semester}</p>
          </div>
        </CardContent>
      </Card>

      {/* System Prompt */}
      <Card>
        <CardHeader>
          <CardTitle>System Prompt</CardTitle>
          <CardDescription>
            The base instructions sent to the LLM with every query
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            value={systemPrompt}
            onChange={(e) => {
              setSystemPrompt(e.target.value);
              markDirty();
            }}
            rows={8}
            className="font-mono text-sm"
          />
          <p className="text-muted-foreground mt-2 text-xs">
            {systemPrompt.length} characters
          </p>
        </CardContent>
      </Card>

      {/* RAG Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>RAG Configuration</CardTitle>
          <CardDescription>
            Tuning parameters for retrieval-augmented generation
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Label>Top K (chunks retrieved)</Label>
              <span className="text-muted-foreground text-sm font-medium">
                {topK}
              </span>
            </div>
            <Slider
              value={[topK]}
              onValueChange={([val]) => {
                setTopK(val);
                markDirty();
              }}
              min={1}
              max={20}
              step={1}
            />
          </div>
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Label>Similarity Threshold</Label>
              <span className="text-muted-foreground text-sm font-medium">
                {similarityThreshold.toFixed(2)}
              </span>
            </div>
            <Slider
              value={[similarityThreshold]}
              onValueChange={([val]) => {
                setSimilarityThreshold(val);
                markDirty();
              }}
              min={0.3}
              max={1.0}
              step={0.05}
            />
          </div>
        </CardContent>
      </Card>

      {/* Rate Limiting */}
      <Card>
        <CardHeader>
          <CardTitle>Rate Limiting</CardTitle>
          <CardDescription>
            Maximum number of queries a student can make per day
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Input
              type="number"
              value={maxQueriesPerDay}
              onChange={(e) => {
                setMaxQueriesPerDay(Number(e.target.value));
                markDirty();
              }}
              min={1}
              max={500}
              className="w-32"
            />
            <span className="text-muted-foreground text-sm">queries / day</span>
          </div>
        </CardContent>
      </Card>

      {/* Models */}
      <Card>
        <CardHeader>
          <CardTitle>Models</CardTitle>
          <CardDescription>
            Override the default Anthropic model IDs used for this course.
            Leave blank to use the platform default. Embedding model is locked
            at the schema level — changing it requires a full re-embed and a
            developer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="answerModel">Answer model (Claude Sonnet)</Label>
            <Input
              id="answerModel"
              type="text"
              placeholder="default: claude-sonnet-4-5-20250414"
              value={answerModel}
              onChange={(e) => {
                setAnswerModel(e.target.value);
                markDirty();
              }}
              className="mt-1 font-mono text-xs"
            />
          </div>
          <div>
            <Label htmlFor="utilityModel">
              Utility model (Claude Haiku — used for reformulation, rerank, titles)
            </Label>
            <Input
              id="utilityModel"
              type="text"
              placeholder="default: claude-haiku-4-5-20251001"
              value={utilityModel}
              onChange={(e) => {
                setUtilityModel(e.target.value);
                markDirty();
              }}
              className="mt-1 font-mono text-xs"
            />
          </div>
          <div className="text-muted-foreground space-y-1 text-xs">
            <p>
              <span className="font-medium">Embedding model (read-only):</span>{" "}
              <code>{course.settings.embeddingModel}</code> @{" "}
              {course.settings.embeddingDimensions}d
            </p>
            <p>
              If a model retires, the platform automatically falls back to a
              previous Claude version. Check{" "}
              <a
                href="/api/health/models"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                /api/health/models
              </a>{" "}
              to verify each model is currently reachable.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Save Button */}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={!isDirty || saving}>
          {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
          Save Settings
        </Button>
      </div>

      {/* Danger Zone */}
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle className="text-destructive">Danger Zone</CardTitle>
          <CardDescription>
            Irreversible actions that affect production data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Clear Semantic Cache</p>
              <p className="text-muted-foreground text-xs">
                Removes all cached responses. New queries will hit the LLM.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={clearingCache}>
                  {clearingCache && (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  )}
                  Clear Cache
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear Semantic Cache?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will delete all cached query responses for this course.
                    All future queries will be processed fresh by the LLM until
                    the cache repopulates. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearCache}>
                    Clear Cache
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Re-embed All Documents</p>
              <p className="text-muted-foreground text-xs">
                Reprocesses every document with fresh embeddings. Takes several
                minutes.
              </p>
              {isReembedding && (
                <div className="mt-2 flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin text-primary" />
                  <span className="text-xs text-primary">
                    Re-embedding in progress
                    {course.reembedProgress !== undefined &&
                      ` (${course.reembedProgress}%)`}
                  </span>
                </div>
              )}
              {course.reembedStatus === "complete" && (
                <p className="mt-2 text-xs text-green-600 dark:text-green-400">
                  Re-embedding complete
                </p>
              )}
              {course.reembedStatus === "error" && (
                <p className="text-destructive mt-2 text-xs">
                  Re-embedding encountered errors
                </p>
              )}
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isReembedding}
                >
                  {isReembedding && (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  )}
                  Re-embed
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Re-embed All Documents?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will delete all existing chunks and reprocess every
                    document in the course. The chatbot may give degraded
                    responses during processing. This can take several minutes.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleReembed}>
                    Re-embed All
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
