// Fragmento home — es. Chaves prefixadas com "home.".
// Cobre Dashboard, Amigos, Notícias e Favoritos.
const dict: Record<string, string> = {
  // Comunes a las páginas de este grupo
  "home.common.refresh": "Actualizar",
  "home.common.refreshAll": "Actualizar todo",
  "home.common.seeAll": "Ver todos",
  "home.common.seeAllFeminine": "Ver todas",
  "home.common.friends": "Amigos",
  "home.common.news": "Noticias",
  "home.common.noNews": "No hay noticias por aquí",
  "home.common.newsEmptyHint": "Cuando VRChat publique novedades, aparecerán aquí.",
  "home.common.openItem": "Abrir: {title}",
  "home.common.tryOtherName": "Prueba con otro nombre.",
  "home.common.save": "Guardar",
  "home.common.enter": "Unirse",
  "home.common.byAuthor": "por {name}",

  // Panel — encabezado y perfil
  "home.dashboard.title": "Inicio",
  "home.dashboard.subtitle": "Resumen de tu cuenta, amigos en línea y proyectos.",
  "home.dashboard.openVrchat": "Abrir VRChat",
  "home.dashboard.openingVrchat": "Abriendo VRChat…",
  "home.dashboard.friendsOnlineStat_one": "amigo en línea",
  "home.dashboard.friendsOnlineStat_other": "amigos en línea",
  "home.dashboard.playingAndWeb": "· {playing} jugando · {web} en la web",
  "home.dashboard.avatarsStat_one": "avatar",
  "home.dashboard.avatarsStat_other": "avatares",
  "home.dashboard.worldsStat_one": "mundo",
  "home.dashboard.worldsStat_other": "mundos",
  "home.dashboard.favoritesStat_one": "favorito",
  "home.dashboard.favoritesStat_other": "favoritos",
  "home.dashboard.projectsStat_one": "proyecto",
  "home.dashboard.projectsStat_other": "proyectos",
  "home.dashboard.seeMyProfile": "Ver mi perfil",
  "home.dashboard.currentAvatar": "Avatar actual: {name}",

  // Panel — amigos en línea
  "home.dashboard.friendsOnlineTitle": "Amigos en línea",
  "home.dashboard.friendsOnlineCount": "({count} · {playing} jugando · {web} en la web)",
  "home.dashboard.noFriendsOnline": "Ningún amigo en línea ahora",
  "home.dashboard.noFriendsOnlineHint":
    "Cuando alguien se conecte, aparecerá aquí con el marco de su rango y el mundo en el que está.",
  "home.dashboard.seeProfileOf": "Ver el perfil de {name}",

  // Panel — noticias
  "home.dashboard.newsSourcesFailed": "Las fuentes de noticias no han respondido esta vez.",

  // Panel — mundos fijados
  "home.dashboard.pinnedWorldsTitle": "Mundos fijados",
  "home.dashboard.seeWorlds": "Ver mundos",
  "home.dashboard.noPinnedWorlds": "Ningún mundo fijado",
  "home.dashboard.noPinnedWorldsHint":
    "Fija hasta 4 mundos con el botón Fijar en la página de un mundo (o en la chincheta de la tarjeta) para unirte a ellos rápidamente desde aquí.",
  "home.dashboard.worldUnavailable": "Mundo no disponible",
  "home.dashboard.worldLoadFailed": "No se ha podido cargar este mundo.",
  "home.dashboard.unpinWorld": "Desfijar {name}",
  "home.dashboard.seeWorldNamed": "Ver {name}",
  "home.dashboard.seeWorld": "Ver mundo",
  "home.dashboard.openingWorld": "Abriendo el mundo en VRChat…",
  "home.dashboard.unpinFromHome": "Desfijar de la pantalla de inicio",

  // Panel — avatares, mundos y proyectos
  "home.dashboard.myAvatars": "Mis avatares",
  "home.dashboard.noAvatars": "Ningún avatar",
  "home.dashboard.myWorlds": "Mis mundos",
  "home.dashboard.noWorlds": "Ningún mundo",
  "home.dashboard.alcomProjects": "Proyectos de ALCOM",
  "home.dashboard.openAlcom": "Abrir ALCOM",
  "home.dashboard.noProjects": "No se ha encontrado ningún proyecto",
  "home.dashboard.noProjectsHint": "Configura las carpetas de proyectos en Ajustes → ALCOM.",
  "home.dashboard.projectMeta_one": "Unity {version} · {count} paquete",
  "home.dashboard.projectMeta_other": "Unity {version} · {count} paquetes",
  "home.dashboard.projectModified": "Modificado el {date}",

  // Panel — estado del usuario
  "home.dashboard.statusActive": "Activo",
  "home.dashboard.statusJoinMe": "Puedes unirte",
  "home.dashboard.statusAskMe": "Pregunta antes",
  "home.dashboard.statusBusy": "No molestar",
  "home.dashboard.statusOffline": "Desconectado",
  "home.dashboard.statusUpdated": "Estado actualizado.",
  "home.dashboard.statusUpdateFailed": "No se ha podido actualizar el estado: {error}",
  "home.dashboard.changeMyStatus": "Cambiar mi estado",
  "home.dashboard.statusMessage": "Mensaje de estado",
  "home.dashboard.statusMessagePlaceholder": "Ej.: en Unity, vuelvo enseguida",

  // Panel — indicador de actualización
  "home.dashboard.refreshing": "actualizando…",
  "home.dashboard.refreshesEvery30s": "se actualiza cada 30 s",
  "home.dashboard.updatedRelative": "actualizado {relative}",

  // Amigos
  "home.friends.summary":
    "{playing} jugando ahora · {web} en línea en la web · {offline} desconectados. Haz clic en alguien para ver su perfil completo.",
  "home.friends.myFriends": "Mis amigos",
  "home.friends.searchPeople": "Buscar personas",
  "home.friends.filterPlaceholder": "Filtrar amigos…",
  "home.friends.filterAll": "Todos ({count})",
  "home.friends.nobodyHere": "Nadie por aquí",
  "home.friends.noFriendMatchesFilter": "Ningún amigo coincide con el filtro.",
  "home.friends.searchPlaceholder": "Buscar personas en VRChat…",
  "home.friends.search": "Buscar",
  "home.friends.searchAnyone": "Busca a cualquier persona",
  "home.friends.searchAnyoneHint": "Encuentra usuarios por su nombre y abre su perfil completo.",
  "home.friends.nobodyFound": "No se ha encontrado a nadie",
  "home.friends.requestSent": "Solicitud enviada",
  "home.friends.add": "Añadir",
  "home.friends.friendBadge": "Amigo",
  "home.friends.youBadge": "Tú",
  "home.friends.requestSentToast": "Solicitud de amistad enviada a {name}.",

  // Noticias
  "home.news.subtitle": "Novedades de VRChat y el estado de los servidores, en un solo sitio.",
  "home.news.serversOperational": "Servidores de VRChat operativos",
  "home.news.serverStatus": "Estado de los servidores",
  "home.news.serverStatusUnavailable": "Estado de los servidores no disponible",
  "home.news.componentsWithProblem_one": "{count} componente con problemas ahora.",
  "home.news.componentsWithProblem_other": "{count} componentes con problemas ahora.",
  "home.news.noIncidents": "No se ha notificado ningún incidente.",
  "home.news.statusCheckFailed": "No se ha podido consultar el estado ahora.",
  "home.news.sourcesFailedRetry":
    "Las fuentes de noticias no han respondido esta vez. Prueba a actualizar.",
  "home.news.readOnSite": "Leer en el sitio",
  "home.news.someSourcesFailed": "Algunas fuentes han fallado:",

  // Favoritos — general
  "home.favorites.title": "Favoritos",
  "home.favorites.summary_one":
    "{count} favorito en total, organizados en tus bibliotecas de VRChat.",
  "home.favorites.summary_other":
    "{count} favoritos en total, organizados en tus bibliotecas de VRChat.",
  "home.favorites.tabAvatars": "Avatares ({count})",
  "home.favorites.tabWorlds": "Mundos ({count})",
  "home.favorites.tabFriends": "Amigos ({count})",
  "home.favorites.filterPlaceholder": "Filtrar favoritos…",
  "home.favorites.favoriteAvatars": "Avatares favoritos",
  "home.favorites.favoriteWorlds": "Mundos favoritos",
  "home.favorites.favoriteFriends": "Amigos favoritos",
  "home.favorites.groupNumber": "Grupo {count}",
  "home.favorites.noFavoriteAvatars": "Ningún avatar favorito",
  "home.favorites.noFavoriteWorlds": "Ningún mundo favorito",
  "home.favorites.noFavoriteFriends": "Ningún amigo favorito",
  "home.favorites.emptyHint":
    "Marca elementos como favoritos en VRChat o aquí en el panel y aparecerán en esta zona.",
  "home.favorites.nothingMatchesFilter": "Nada coincide con el filtro",

  // Favoritos — bibliotecas
  "home.favorites.libraries": "Bibliotecas",
  "home.favorites.createLibrary": "Crear biblioteca",
  "home.favorites.renameLibraryEllipsis": "Renombrar biblioteca…",
  "home.favorites.deleteLibraryEllipsis": "Eliminar biblioteca…",
  "home.favorites.noLibrariesInTab": "Aún no hay bibliotecas en esta pestaña.",
  "home.favorites.renameWhichLibrary": "¿Qué biblioteca quieres renombrar?",
  "home.favorites.deleteWhichLibrary": "¿Qué biblioteca quieres eliminar?",
  "home.favorites.back": "← Volver",
  "home.favorites.allLibraries": "Todas",
  "home.favorites.noLibrary": "Sin biblioteca",
  "home.favorites.emptyLibrary": "Biblioteca vacía",
  "home.favorites.emptyLibraryHint": "Mueve elementos aquí con el corazón de cada favorito.",
  "home.favorites.librariesLoadFailed":
    "No se han podido cargar las bibliotecas de esta pestaña ({error}). Los favoritos siguen apareciendo; crear o mover puede fallar hasta que la API responda.",
  "home.favorites.retry": "Intentarlo de nuevo",
  "home.favorites.noLibrariesReturned":
    "No se ha devuelto ninguna biblioteca para esta pestaña. Crea una en el menú “Bibliotecas” para organizar estos favoritos.",
  "home.favorites.newLibrary": "Nueva biblioteca",
  "home.favorites.libraryName": "Nombre de la biblioteca",
  "home.favorites.libraryNamePlaceholder": "Ej.: Favoritos de verdad",
  "home.favorites.libraryCreated": "Biblioteca “{name}” creada.",
  "home.favorites.libraryCreateFailed": "No se ha podido crear la biblioteca: {error}",
  "home.favorites.renameLibrary": "Renombrar biblioteca",
  "home.favorites.newName": "Nuevo nombre",
  "home.favorites.rename": "Renombrar",
  "home.favorites.libraryRenamed": "Biblioteca renombrada a “{name}”.",
  "home.favorites.libraryRenameFailed": "No se ha podido renombrar la biblioteca: {error}",
  "home.favorites.deleteLibrary": "Eliminar biblioteca",
  "home.favorites.deleteLibraryConfirm":
    "¿Eliminar la biblioteca “{name}”? Sus elementos pueden volver a la biblioteca predeterminada.",
  "home.favorites.libraryDeleted": "Biblioteca “{name}” eliminada.",
  "home.favorites.libraryDeleteFailed": "No se ha podido eliminar la biblioteca: {error}",
};
export default dict;
