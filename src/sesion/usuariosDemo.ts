// Falso login para la demo (vídeo de presentación): cada perfil entra siempre con el mismo usuario.
// Se sustituirá por el login real (UT 1092). Para cambiarlos, basta con poner aquí otros ids de Supabase.
export const USUARIOS_DEMO = {
  familia: 'a407b46e-0c1a-4d66-83c1-a1ccfbdf07ad', // paciente Leo (familia de Carmen Ruiz), creado para la Feria de Proyectos
  terapeuta: '10000000-0000-0000-0000-000000000002', // Javier Ortega
};

// Al cargar la lista, se elige el usuario de la demo; si no estuviera en la base de datos, el primero (como antes)
export const elegirPorDefecto = <T extends { id: string }>(lista: T[], idDemo: string): string | null =>
  lista.find((u) => u.id === idDemo)?.id ?? lista[0]?.id ?? null;
