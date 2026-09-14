import { Fragment } from "react";
import { Dialog, Transition } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

const sizes = {
  xs: "max-w-sm sm:max-w-md",
  sm: "max-w-md sm:max-w-lg",
  md: "max-w-lg sm:max-w-xl",
  lg: "max-w-2xl sm:max-w-3xl",
  xl: "max-w-4xl sm:max-w-5xl",
};

export const Modal = ({ isOpen, onClose, title, children, size = "md", footer, bodyClassName }) => (
  <Transition appear show={isOpen} as={Fragment}>
    <Dialog as="div" className="relative z-50" onClose={onClose}>
      {/* Backdrop — Clean dark overlay */}
      <Transition.Child
        as={Fragment}
        enter="ease-out duration-200" enterFrom="opacity-0" enterTo="opacity-100"
        leave="ease-in duration-150"  leaveFrom="opacity-100" leaveTo="opacity-0"
      >
        <div className="fixed inset-0 bg-[#1F2420]/60 dark:bg-black/80" aria-hidden="true" />
      </Transition.Child>

      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-3 sm:p-4 md:p-6">
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-200" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100"
            leave="ease-in duration-150"  leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95"
          >
            <Dialog.Panel
              className={clsx(
                "w-full mx-auto",
                "bg-white dark:bg-dark-card",
                "border border-[#E8E2D8] dark:border-dark-border",
                "rounded-2xl shadow-[0_12px_40px_rgba(31,36,32,0.16)] overflow-hidden max-h-[90vh] flex flex-col",
                sizes[size]
              )}
            >
              {/* Header */}
              {title !== null && title !== false && (
                <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-[#E8E2D8] dark:border-dark-border flex-shrink-0">
                  <Dialog.Title className="text-base sm:text-lg md:text-xl font-bold text-[#1F2420] dark:text-dark-text tracking-tight font-sans">
                    {title}
                  </Dialog.Title>
                  <button
                    onClick={onClose}
                    className="p-1.5 rounded-xl text-[#756F67] hover:text-[#173D29] hover:bg-[#E5ECE7] dark:hover:bg-dark-elevated transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              )}

              {/* Body */}
              <div className={clsx("overflow-y-auto flex-1", bodyClassName !== undefined ? bodyClassName : "px-4 sm:px-6 py-3 sm:py-4 md:py-5")}>
                {children}
              </div>

              {/* Footer */}
              {footer && (
                <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#E8E2D8] dark:border-dark-border flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 bg-[#FAF7F2] dark:bg-dark-surface/50 rounded-b-2xl flex-shrink-0">
                  {footer}
                </div>
              )}
            </Dialog.Panel>
          </Transition.Child>
        </div>
      </div>
    </Dialog>
  </Transition>
);

export const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  variant = "danger",
  loading = false,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    size="xs"
    footer={
      <div className="flex flex-col sm:flex-row gap-2 w-full">
        <button
          onClick={onClose}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-[#1F2420] dark:text-dark-text border border-[#E8E2D8] dark:border-dark-border rounded-xl hover:bg-[#EFEAE2] transition-all cursor-pointer text-center"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={loading}
          className={clsx(
            "w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-white rounded-xl transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shadow-xs",
            variant === "danger"
              ? "bg-[#A64D45] hover:bg-[#1E4631]"
              : variant === "warning"
              ? "bg-[#A98245] hover:bg-amber-600"
              : "bg-[#173D29] hover:bg-[#1E4631]"
          )}
        >
          {loading && (
            <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          {loading ? "Processing…" : confirmLabel}
        </button>
      </div>
    }
  >
    <p className="text-xs sm:text-sm text-[#756F67] dark:text-dark-muted leading-relaxed font-medium">{message}</p>
  </Modal>
);
