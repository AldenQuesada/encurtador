// Chave pública do Supabase. É anon por definição: fica no navegador de quem
// responde e só consegue o que as políticas de acesso permitem — ler quiz ativo
// e chamar submit_quiz. Não dá acesso a lead nem a resposta de ninguém.
window.QUIZ_CONFIG = {
  url:  'https://gqibxdwvagjvvhixmcsg.supabase.co',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxaWJ4ZHd2YWdqdnZoaXhtY3NnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyODQ4MzIsImV4cCI6MjEwNTg2MDgzMn0.W1J5Ykd5zg5KmyQ91Hzas2NfAZytJmIgmfi8SwBWLyw',
  slug: 'insonia',
  // Quizzes cujas perguntas vêm do editor do adspy (Alden, 01/01/2027): o que o Luiz salva no editor
  // vale na próxima visita, sem publicar nada. Chave = linha do quiz no ar; slug = quiz no editor.
  // Destino, checkout e pixel NÃO vêm de lá: continuam os da linha do ar. Apagar a linha = quiz antigo.
  editor: { 'insonia-vcs': { url: 'https://oqboitkpcvuaudouwvkl.supabase.co', chave: 'sb_publishable_51aSX9JKH3XSyEr58IiIAA_thx33JKD', slug: 'insonia' } },
  // Carpeta en aldenquesada.org -> página de venta (línea en la base). Lo leen la página, las legales,
  // la medición y herramientas/publicar_dominio.py. Vivir con Salud no va aquí: sigue en ?q=insonia-vcs.
  libros: { insomnio: 'insonia', menopausia: 'menopausia', diabetes: 'fin-diabetes', complicaciones: 'fin-complicaciones', 'adulto-mayor': 'adulto-mayor' }
};
