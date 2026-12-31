// Fragmento home — pt-BR. Chaves prefixadas com "home.".
// Cobre Dashboard, Amigos, Notícias e Favoritos.
const dict: Record<string, string> = {
  // Comuns às páginas deste grupo
  "home.common.refresh": "Atualizar",
  "home.common.refreshAll": "Atualizar tudo",
  "home.common.seeAll": "Ver todos",
  "home.common.seeAllFeminine": "Ver todas",
  "home.common.friends": "Amigos",
  "home.common.news": "Notícias",
  "home.common.noNews": "Nenhuma notícia por aqui",
  "home.common.newsEmptyHint": "Quando o VRChat publicar novidades, elas aparecem aqui.",
  "home.common.openItem": "Abrir: {title}",
  "home.common.tryOtherName": "Tente outro nome.",
  "home.common.save": "Salvar",
  "home.common.enter": "Entrar",
  "home.common.byAuthor": "por {name}",

  // Dashboard — cabeçalho e perfil
  "home.dashboard.title": "Início",
  "home.dashboard.subtitle": "Resumo da sua conta, amigos online e projetos.",
  "home.dashboard.openVrchat": "Abrir VRChat",
  "home.dashboard.openingVrchat": "Abrindo o VRChat…",
  "home.dashboard.friendsOnlineStat_one": "amigo online",
  "home.dashboard.friendsOnlineStat_other": "amigos online",
  "home.dashboard.playingAndWeb": "· {playing} jogando · {web} na web",
  "home.dashboard.avatarsStat_one": "avatar",
  "home.dashboard.avatarsStat_other": "avatares",
  "home.dashboard.worldsStat_one": "mundo",
  "home.dashboard.worldsStat_other": "mundos",
  "home.dashboard.favoritesStat_one": "favorito",
  "home.dashboard.favoritesStat_other": "favoritos",
  "home.dashboard.projectsStat_one": "projeto",
  "home.dashboard.projectsStat_other": "projetos",
  "home.dashboard.seeMyProfile": "Ver meu perfil",
  "home.dashboard.currentAvatar": "Avatar atual: {name}",

  // Dashboard — amigos online
  "home.dashboard.friendsOnlineTitle": "Amigos online",
  "home.dashboard.friendsOnlineCount": "({count} · {playing} jogando · {web} na web)",
  "home.dashboard.noFriendsOnline": "Nenhum amigo online agora",
  "home.dashboard.noFriendsOnlineHint":
    "Quando alguém entrar, aparece aqui com a moldura do rank e o mundo onde está.",
  "home.dashboard.seeProfileOf": "Ver perfil de {name}",

  // Dashboard — notícias
  "home.dashboard.newsSourcesFailed": "As fontes de notícias não responderam desta vez.",

  // Dashboard — mundos fixados
  "home.dashboard.pinnedWorldsTitle": "Mundos fixados",
  "home.dashboard.seeWorlds": "Ver mundos",
  "home.dashboard.noPinnedWorlds": "Nenhum mundo fixado",
  "home.dashboard.noPinnedWorldsHint":
    "Fixe até 4 mundos com o botão Fixar na página de um mundo (ou no alfinete do card) para entrar neles rapidinho daqui.",
  "home.dashboard.worldUnavailable": "Mundo indisponível",
  "home.dashboard.worldLoadFailed": "Não foi possível carregar este mundo.",
  "home.dashboard.unpinWorld": "Desfixar {name}",
  "home.dashboard.seeWorldNamed": "Ver {name}",
  "home.dashboard.seeWorld": "Ver mundo",
  "home.dashboard.openingWorld": "Abrindo o mundo no VRChat…",
  "home.dashboard.unpinFromHome": "Desfixar da tela inicial",

  // Dashboard — avatares, mundos e projetos
  "home.dashboard.myAvatars": "Meus avatares",
  "home.dashboard.noAvatars": "Nenhum avatar",
  "home.dashboard.myWorlds": "Meus mundos",
  "home.dashboard.noWorlds": "Nenhum mundo",
  "home.dashboard.alcomProjects": "Projetos ALCOM",
  "home.dashboard.openAlcom": "Abrir ALCOM",
  "home.dashboard.noProjects": "Nenhum projeto encontrado",
  "home.dashboard.noProjectsHint": "Configure as pastas de projetos em Configurações → ALCOM.",
  "home.dashboard.projectMeta_one": "Unity {version} · {count} pacote",
  "home.dashboard.projectMeta_other": "Unity {version} · {count} pacotes",
  "home.dashboard.projectModified": "Modificado em {date}",

  // Dashboard — status do usuário
  "home.dashboard.statusActive": "Ativo",
  "home.dashboard.statusJoinMe": "Pode entrar",
  "home.dashboard.statusAskMe": "Pergunte antes",
  "home.dashboard.statusBusy": "Não perturbe",
  "home.dashboard.statusOffline": "Offline",
  "home.dashboard.statusUpdated": "Status atualizado.",
  "home.dashboard.statusUpdateFailed": "Não foi possível atualizar o status: {error}",
  "home.dashboard.changeMyStatus": "Alterar meu status",
  "home.dashboard.statusMessage": "Mensagem de status",
  "home.dashboard.statusMessagePlaceholder": "Ex.: no Unity, já volto",

  // Dashboard — indicador de atualização
  "home.dashboard.refreshing": "atualizando…",
  "home.dashboard.refreshesEvery30s": "atualiza a cada 30s",
  "home.dashboard.updatedRelative": "atualizado {relative}",

  // Amigos
  "home.friends.summary":
    "{playing} jogando agora · {web} online na web · {offline} offline. Clique em alguém para ver o perfil completo.",
  "home.friends.myFriends": "Meus amigos",
  "home.friends.searchPeople": "Buscar pessoas",
  "home.friends.filterPlaceholder": "Filtrar amigos…",
  "home.friends.filterAll": "Todos ({count})",
  "home.friends.nobodyHere": "Ninguém aqui",
  "home.friends.noFriendMatchesFilter": "Nenhum amigo corresponde ao filtro.",
  "home.friends.searchPlaceholder": "Buscar pessoas no VRChat…",
  "home.friends.search": "Buscar",
  "home.friends.searchAnyone": "Busque qualquer pessoa",
  "home.friends.searchAnyoneHint": "Encontre usuários pelo nome e abra o perfil completo.",
  "home.friends.nobodyFound": "Ninguém encontrado",
  "home.friends.requestSent": "Pedido enviado",
  "home.friends.add": "Adicionar",
  "home.friends.friendBadge": "Amigo",
  "home.friends.youBadge": "Você",
  "home.friends.requestSentToast": "Pedido de amizade enviado para {name}.",

  // Notícias
  "home.news.subtitle": "Novidades do VRChat e o status dos servidores, num lugar só.",
  "home.news.serversOperational": "Servidores do VRChat operacionais",
  "home.news.serverStatus": "Status dos servidores",
  "home.news.serverStatusUnavailable": "Status dos servidores indisponível",
  "home.news.componentsWithProblem_one": "{count} componente com problema agora.",
  "home.news.componentsWithProblem_other": "{count} componentes com problema agora.",
  "home.news.noIncidents": "Nenhum incidente reportado.",
  "home.news.statusCheckFailed": "Não foi possível consultar o status agora.",
  "home.news.sourcesFailedRetry":
    "As fontes de notícias não responderam desta vez. Tente atualizar.",
  "home.news.readOnSite": "Ler no site",
  "home.news.someSourcesFailed": "Algumas fontes falharam:",

  // Favoritos — geral
  "home.favorites.title": "Favoritos",
  "home.favorites.summary_one":
    "{count} favorito no total, organizados pelas suas bibliotecas do VRChat.",
  "home.favorites.summary_other":
    "{count} favoritos no total, organizados pelas suas bibliotecas do VRChat.",
  "home.favorites.tabAvatars": "Avatares ({count})",
  "home.favorites.tabWorlds": "Mundos ({count})",
  "home.favorites.tabFriends": "Amigos ({count})",
  "home.favorites.filterPlaceholder": "Filtrar favoritos…",
  "home.favorites.favoriteAvatars": "Avatares favoritos",
  "home.favorites.favoriteWorlds": "Mundos favoritos",
  "home.favorites.favoriteFriends": "Amigos favoritos",
  "home.favorites.groupNumber": "Grupo {count}",
  "home.favorites.noFavoriteAvatars": "Nenhum avatar favorito",
  "home.favorites.noFavoriteWorlds": "Nenhum mundo favorito",
  "home.favorites.noFavoriteFriends": "Nenhum amigo favorito",
  "home.favorites.emptyHint":
    "Favorite itens no VRChat ou aqui no painel e eles aparecem nesta área.",
  "home.favorites.nothingMatchesFilter": "Nada corresponde ao filtro",

  // Favoritos — bibliotecas
  "home.favorites.libraries": "Bibliotecas",
  "home.favorites.createLibrary": "Criar biblioteca",
  "home.favorites.renameLibraryEllipsis": "Renomear biblioteca…",
  "home.favorites.deleteLibraryEllipsis": "Excluir biblioteca…",
  "home.favorites.noLibrariesInTab": "Nenhuma biblioteca nesta aba ainda.",
  "home.favorites.renameWhichLibrary": "Renomear qual biblioteca?",
  "home.favorites.deleteWhichLibrary": "Excluir qual biblioteca?",
  "home.favorites.back": "← Voltar",
  "home.favorites.allLibraries": "Todas",
  "home.favorites.noLibrary": "Sem biblioteca",
  "home.favorites.emptyLibrary": "Biblioteca vazia",
  "home.favorites.emptyLibraryHint": "Mova itens para cá pelo coração de cada favorito.",
  "home.favorites.librariesLoadFailed":
    "Não foi possível carregar as bibliotecas desta aba ({error}). Os favoritos continuam listados; criar/mover pode falhar até a API responder.",
  "home.favorites.retry": "Tentar de novo",
  "home.favorites.noLibrariesReturned":
    "Nenhuma biblioteca retornada para esta aba. Crie uma no menu “Bibliotecas” para organizar estes favoritos.",
  "home.favorites.newLibrary": "Nova biblioteca",
  "home.favorites.libraryName": "Nome da biblioteca",
  "home.favorites.libraryNamePlaceholder": "Ex.: Favoritos de verdade",
  "home.favorites.libraryCreated": "Biblioteca “{name}” criada.",
  "home.favorites.libraryCreateFailed": "Não foi possível criar a biblioteca: {error}",
  "home.favorites.renameLibrary": "Renomear biblioteca",
  "home.favorites.newName": "Novo nome",
  "home.favorites.rename": "Renomear",
  "home.favorites.libraryRenamed": "Biblioteca renomeada para “{name}”.",
  "home.favorites.libraryRenameFailed": "Não foi possível renomear a biblioteca: {error}",
  "home.favorites.deleteLibrary": "Excluir biblioteca",
  "home.favorites.deleteLibraryConfirm":
    "Excluir a biblioteca “{name}”? Os itens dela podem voltar para a biblioteca padrão.",
  "home.favorites.libraryDeleted": "Biblioteca “{name}” excluída.",
  "home.favorites.libraryDeleteFailed": "Não foi possível excluir a biblioteca: {error}",
};
export default dict;
