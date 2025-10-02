export default function SplashScreen() {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-muted">
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-primary text-sm font-medium">Carregando Banco Amigão...</p>
      </div>
    </div>
  );
}
