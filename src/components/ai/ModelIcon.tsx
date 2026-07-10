import geminiSvg from "@/assets/models/gemini.svg";
import openaiSvg from "@/assets/models/openai.svg";

interface ModelIconProps {
  modelId: string;
  size?: number;
  className?: string;
}

/**
 * Real provider SVG for an AI model ID like "google/gemini-3-flash-preview"
 * or "openai/gpt-5-mini". Used in the model picker and Action Tracker header.
 */
const ModelIcon = ({ modelId, size = 14, className = "" }: ModelIconProps) => {
  const isOpenAI = modelId.startsWith("openai/");
  const src = isOpenAI ? openaiSvg : geminiSvg;
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={isOpenAI ? "OpenAI" : "Google Gemini"}
      className={`inline-block shrink-0 ${isOpenAI ? "dark:invert" : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

export default ModelIcon;
