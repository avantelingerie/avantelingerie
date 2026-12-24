import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog.jsx';

export default function WelcomeModal() {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Só mostramos o popup se estiver estritamente na Home page
    if (location.pathname !== '/') {
      setIsOpen(false);
      return;
    }

    // Check if the user has already seen the modal
    const hasSeenModal = localStorage.getItem('avante_welcome_seen_2027');
    
    if (!hasSeenModal) {
      // Small delay so it doesn't pop up instantly jarring the user
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 1500);
      
      return () => clearTimeout(timer);
    }
  }, [location.pathname]);

  const handleClose = () => {
    setIsOpen(false);
    localStorage.setItem('avante_welcome_seen_2027', 'true');
  };

  const handleNavigate = () => {
    // Modal estritamente informativo: ao clicar, apenas fecha e mantém o cliente navegando na Home
    handleClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) handleClose();
    }}>
      <DialogContent className="max-w-[90vw] md:max-w-2xl p-0 overflow-visible bg-transparent border-none shadow-none [&>button]:hidden">
        <div className="relative group cursor-pointer" onClick={handleNavigate}>
          {/* We add an explicit close button just in case the one on the image isn't obvious or clickable enough */}
          <button 
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
            }}
            className="absolute top-2 right-2 md:top-4 md:right-4 z-50 p-2 rounded-full bg-black/50 text-white hover:bg-black/80 transition-colors border border-white/25"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
          
          <img 
            src="/popup-drop-avante-2027.png?v=2" 
            alt="Drop Avante 2027 - Compre Direto da Fábrica - Avante Lingerie" 
            className="w-full h-auto object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.55)] transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
