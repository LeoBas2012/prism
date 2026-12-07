import { motion } from "framer-motion";
import { Download, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { download } from "../services/files";
import { useMessages } from "../stores/messages";
import { IconButton } from "./IconButton";

export function Lightbox({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <img src={src} alt={name} onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-[90vw] rounded-xl" />
      <div className="glass-raised absolute top-12 right-4 flex rounded-lg p-1" onClick={(e) => e.stopPropagation()}>
        <IconButton label="Scarica" onClick={() => void download(src, name).catch((e) => useMessages.setState({ error: String(e) }))}>
          <Download size={16} />
        </IconButton>
        <IconButton label="Chiudi anteprima" onClick={onClose}><X size={16} /></IconButton>
      </div>
    </motion.div>,
    document.body,
  );
}
