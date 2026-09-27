/** About section. */
import { ExternalLink, Github, Twitter } from "lucide-react";
import { Button } from "@/components/Button";
import { BrandMark } from "@/components/BrandMark";

export function AboutSection() {
  return (
    <div className="max-w-lg animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="text-center mb-8">
        <BrandMark className="mx-auto mb-4 h-12 w-12 text-violet-400" />
        <h2 className="font-display text-2xl font-bold text-white mb-1">Snipwise</h2>
        <p className="text-gray-400">Version 0.1.0</p>
        <p className="text-xs text-gray-500 mt-2">A local-first clipboard manager with instant format conversion</p>
      </div>

      <div className="space-y-4">
        <Button variant="ghost" onClick={() => window.open("https://github.com/snipwise/snipwise", "_blank")} className="w-full justify-start">
          <Github className="w-4 h-4" />
          <span className="ml-2">GitHub Repository</span>
          <ExternalLink className="ml-auto w-4 h-4" />
        </Button>
        <Button variant="ghost" onClick={() => window.open("https://twitter.com/snipwise", "_blank")} className="w-full justify-start">
          <Twitter className="w-4 h-4" />
          <span className="ml-2">Follow on Twitter</span>
          <ExternalLink className="ml-auto w-4 h-4" />
        </Button>

        <div className="pt-4 border-t border-gray-800">
          <p className="text-xs text-gray-500 text-center">
            Built with Tauri v2, React, TypeScript, and Rust.
            <br />
            Licensed under MIT.
          </p>
        </div>
      </div>
    </div>
  );
}