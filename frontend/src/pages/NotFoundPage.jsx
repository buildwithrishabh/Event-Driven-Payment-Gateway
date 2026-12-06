import { Link } from "react-router-dom";
import { Compass, Home } from "lucide-react";
import { Card, CardBody } from "../components/ui/Card.jsx";

export default function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#0B0C0E] p-6">
      <Card className="w-full max-w-md border-[#222429] bg-[#131417]">
        <CardBody className="flex flex-col items-center py-12 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-[#1A1C21] text-[#A1A1AA] border border-[#26282E]">
            <Compass className="h-5 w-5" />
          </span>
          <p className="mt-5 font-mono text-3xl font-semibold tracking-tight text-[#FAFAFA]">
            404
          </p>
          <h1 className="mt-2 text-sm font-semibold text-[#F4F4F5]">Page not found</h1>
          <p className="mt-1 text-sm text-zinc-400">
            The page you're looking for doesn't exist in the console.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Home className="h-4 w-4" />
            Back to overview
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
