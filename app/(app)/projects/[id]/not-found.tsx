import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

export default function ProjectNotFound() {
  return (
    <div className="mx-auto max-w-2xl pt-10">
      <Card className="border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/50">
        <CardHeader>
          <CardTitle className="text-2xl">Project not found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-6 text-slate-600">
          <p>
            This project does not exist, or it is not available for the current
            signed-in user.
          </p>
          <Button asChild>
            <Link href="/projects">Back to projects</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
