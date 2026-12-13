import { Link } from "react-router-dom";
import { Compass, Home } from "lucide-react";
import { buttonClassName } from "../components/ui/Button.jsx";
import { Card, CardBody } from "../components/ui/Card.jsx";

export default function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-fin-canvas p-6">
      <Card className="w-full max-w-md border-fin-border bg-fin-card">
        <CardBody className="flex flex-col items-center py-12 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-lg border border-fin-border bg-fin-inset text-fin-secondary">
            <Compass className="h-5 w-5" />
          </span>
          <p className="mt-5 font-mono text-3xl font-semibold tracking-tight text-fin-primary">
            404
          </p>
          <h1 className="mt-2 text-sm font-semibold text-fin-primary">Page not found</h1>
          <p className="mt-1 text-sm text-fin-secondary">
            The page you're looking for doesn't exist or may have moved.
          </p>
          <Link
            to="/"
            className={buttonClassName({ variant: "primary", size: "lg", className: "mt-6" })}
          >
            <Home className="h-4 w-4" />
            Back to overview
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
