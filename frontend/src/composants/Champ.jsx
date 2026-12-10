export default function Champ({ label, droite, ...props }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-sable/60">
        {label}
      </span>
      <span className="relative block">
        <input
          {...props}
          className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-sable placeholder-sable/30 outline-none transition focus:border-or/70 focus:bg-white/10 focus:ring-4 focus:ring-or/10"
        />
        {droite && <span className="absolute inset-y-0 right-3 flex items-center">{droite}</span>}
      </span>
    </label>
  )
}