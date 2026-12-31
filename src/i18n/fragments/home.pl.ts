// Fragmento home — pl. Chaves prefixadas com "home.".
// Cobre Dashboard, Amigos, Notícias e Favoritos.
const dict: Record<string, string> = {
  // Wspólne dla stron tej grupy
  "home.common.refresh": "Odśwież",
  "home.common.refreshAll": "Odśwież wszystko",
  "home.common.seeAll": "Zobacz wszystkie",
  "home.common.seeAllFeminine": "Zobacz wszystkie",
  "home.common.friends": "Znajomi",
  "home.common.news": "Aktualności",
  "home.common.noNews": "Brak aktualności",
  "home.common.newsEmptyHint": "Gdy VRChat opublikuje nowości, pojawią się tutaj.",
  "home.common.openItem": "Otwórz: {title}",
  "home.common.tryOtherName": "Spróbuj innej nazwy.",
  "home.common.save": "Zapisz",
  "home.common.enter": "Dołącz",
  "home.common.byAuthor": "autor: {name}",

  // Panel — nagłówek i profil
  "home.dashboard.title": "Strona główna",
  "home.dashboard.subtitle": "Podsumowanie konta, znajomi online i projekty.",
  "home.dashboard.openVrchat": "Otwórz VRChat",
  "home.dashboard.openingVrchat": "Otwieranie VRChat…",
  "home.dashboard.friendsOnlineStat_one": "znajomy online",
  "home.dashboard.friendsOnlineStat_other": "znajomych online",
  "home.dashboard.playingAndWeb": "· {playing} w grze · {web} w sieci",
  "home.dashboard.avatarsStat_one": "avatar",
  "home.dashboard.avatarsStat_other": "avatarów",
  "home.dashboard.worldsStat_one": "świat",
  "home.dashboard.worldsStat_other": "światów",
  "home.dashboard.favoritesStat_one": "ulubiony",
  "home.dashboard.favoritesStat_other": "ulubionych",
  "home.dashboard.projectsStat_one": "projekt",
  "home.dashboard.projectsStat_other": "projektów",
  "home.dashboard.seeMyProfile": "Zobacz mój profil",
  "home.dashboard.currentAvatar": "Obecny avatar: {name}",

  // Panel — znajomi online
  "home.dashboard.friendsOnlineTitle": "Znajomi online",
  "home.dashboard.friendsOnlineCount": "({count} · {playing} w grze · {web} w sieci)",
  "home.dashboard.noFriendsOnline": "Żaden znajomy nie jest teraz online",
  "home.dashboard.noFriendsOnlineHint":
    "Gdy ktoś się zaloguje, pojawi się tutaj z ramką rangi i światem, w którym przebywa.",
  "home.dashboard.seeProfileOf": "Zobacz profil użytkownika {name}",

  // Panel — aktualności
  "home.dashboard.newsSourcesFailed": "Źródła aktualności tym razem nie odpowiedziały.",

  // Panel — przypięte światy
  "home.dashboard.pinnedWorldsTitle": "Przypięte światy",
  "home.dashboard.seeWorlds": "Zobacz światy",
  "home.dashboard.noPinnedWorlds": "Brak przypiętych światów",
  "home.dashboard.noPinnedWorldsHint":
    "Przypnij maksymalnie 4 światy przyciskiem Przypnij na stronie świata (albo pinezką na karcie), aby szybko dołączać do nich stąd.",
  "home.dashboard.worldUnavailable": "Świat niedostępny",
  "home.dashboard.worldLoadFailed": "Nie udało się wczytać tego świata.",
  "home.dashboard.unpinWorld": "Odepnij {name}",
  "home.dashboard.seeWorldNamed": "Zobacz {name}",
  "home.dashboard.seeWorld": "Zobacz świat",
  "home.dashboard.openingWorld": "Otwieranie świata w VRChat…",
  "home.dashboard.unpinFromHome": "Odepnij z ekranu głównego",

  // Panel — avatary, światy i projekty
  "home.dashboard.myAvatars": "Moje avatary",
  "home.dashboard.noAvatars": "Brak avatarów",
  "home.dashboard.myWorlds": "Moje światy",
  "home.dashboard.noWorlds": "Brak światów",
  "home.dashboard.alcomProjects": "Projekty ALCOM",
  "home.dashboard.openAlcom": "Otwórz ALCOM",
  "home.dashboard.noProjects": "Nie znaleziono projektów",
  "home.dashboard.noProjectsHint": "Skonfiguruj foldery projektów w Ustawienia → ALCOM.",
  "home.dashboard.projectMeta_one": "Unity {version} · {count} pakiet",
  "home.dashboard.projectMeta_other": "Unity {version} · {count} pakietów",
  "home.dashboard.projectModified": "Zmodyfikowano {date}",

  // Panel — status użytkownika
  "home.dashboard.statusActive": "Aktywny",
  "home.dashboard.statusJoinMe": "Dołącz do mnie",
  "home.dashboard.statusAskMe": "Zapytaj najpierw",
  "home.dashboard.statusBusy": "Nie przeszkadzać",
  "home.dashboard.statusOffline": "Offline",
  "home.dashboard.statusUpdated": "Zaktualizowano status.",
  "home.dashboard.statusUpdateFailed": "Nie udało się zaktualizować statusu: {error}",
  "home.dashboard.changeMyStatus": "Zmień mój status",
  "home.dashboard.statusMessage": "Wiadomość statusu",
  "home.dashboard.statusMessagePlaceholder": "Np.: w Unity, zaraz wracam",

  // Panel — wskaźnik odświeżania
  "home.dashboard.refreshing": "odświeżanie…",
  "home.dashboard.refreshesEvery30s": "odświeża co 30 s",
  "home.dashboard.updatedRelative": "zaktualizowano {relative}",

  // Znajomi
  "home.friends.summary":
    "{playing} gra teraz · {web} online w sieci · {offline} offline. Kliknij kogoś, aby zobaczyć pełny profil.",
  "home.friends.myFriends": "Moi znajomi",
  "home.friends.searchPeople": "Szukaj osób",
  "home.friends.filterPlaceholder": "Filtruj znajomych…",
  "home.friends.filterAll": "Wszyscy ({count})",
  "home.friends.nobodyHere": "Nikogo tu nie ma",
  "home.friends.noFriendMatchesFilter": "Żaden znajomy nie pasuje do filtra.",
  "home.friends.searchPlaceholder": "Szukaj osób w VRChat…",
  "home.friends.search": "Szukaj",
  "home.friends.searchAnyone": "Znajdź dowolną osobę",
  "home.friends.searchAnyoneHint": "Znajdź użytkowników po nazwie i otwórz pełny profil.",
  "home.friends.nobodyFound": "Nikogo nie znaleziono",
  "home.friends.requestSent": "Wysłano zaproszenie",
  "home.friends.add": "Dodaj",
  "home.friends.friendBadge": "Znajomy",
  "home.friends.youBadge": "Ty",
  "home.friends.requestSentToast": "Wysłano zaproszenie do znajomych do użytkownika {name}.",

  // Aktualności
  "home.news.subtitle": "Nowości z VRChat i status serwerów w jednym miejscu.",
  "home.news.serversOperational": "Serwery VRChat działają",
  "home.news.serverStatus": "Status serwerów",
  "home.news.serverStatusUnavailable": "Status serwerów niedostępny",
  "home.news.componentsWithProblem_one": "{count} komponent ma teraz problem.",
  "home.news.componentsWithProblem_other": "{count} komponentów ma teraz problem.",
  "home.news.noIncidents": "Brak zgłoszonych incydentów.",
  "home.news.statusCheckFailed": "Nie udało się teraz sprawdzić statusu.",
  "home.news.sourcesFailedRetry":
    "Źródła aktualności tym razem nie odpowiedziały. Spróbuj odświeżyć.",
  "home.news.readOnSite": "Czytaj na stronie",
  "home.news.someSourcesFailed": "Niektóre źródła zawiodły:",

  // Ulubione — ogólne
  "home.favorites.title": "Ulubione",
  "home.favorites.summary_one":
    "Łącznie {count} ulubiony element, uporządkowany w Twoich bibliotekach VRChat.",
  "home.favorites.summary_other":
    "Łącznie {count} ulubionych elementów, uporządkowanych w Twoich bibliotekach VRChat.",
  "home.favorites.tabAvatars": "Avatary ({count})",
  "home.favorites.tabWorlds": "Światy ({count})",
  "home.favorites.tabFriends": "Znajomi ({count})",
  "home.favorites.filterPlaceholder": "Filtruj ulubione…",
  "home.favorites.favoriteAvatars": "Ulubione avatary",
  "home.favorites.favoriteWorlds": "Ulubione światy",
  "home.favorites.favoriteFriends": "Ulubieni znajomi",
  "home.favorites.groupNumber": "Grupa {count}",
  "home.favorites.noFavoriteAvatars": "Brak ulubionych avatarów",
  "home.favorites.noFavoriteWorlds": "Brak ulubionych światów",
  "home.favorites.noFavoriteFriends": "Brak ulubionych znajomych",
  "home.favorites.emptyHint":
    "Dodawaj elementy do ulubionych w VRChat albo tutaj w panelu, a pojawią się w tym miejscu.",
  "home.favorites.nothingMatchesFilter": "Nic nie pasuje do filtra",

  // Ulubione — biblioteki
  "home.favorites.libraries": "Biblioteki",
  "home.favorites.createLibrary": "Utwórz bibliotekę",
  "home.favorites.renameLibraryEllipsis": "Zmień nazwę biblioteki…",
  "home.favorites.deleteLibraryEllipsis": "Usuń bibliotekę…",
  "home.favorites.noLibrariesInTab": "W tej zakładce nie ma jeszcze bibliotek.",
  "home.favorites.renameWhichLibrary": "Którą bibliotekę chcesz przemianować?",
  "home.favorites.deleteWhichLibrary": "Którą bibliotekę chcesz usunąć?",
  "home.favorites.back": "← Wróć",
  "home.favorites.allLibraries": "Wszystkie",
  "home.favorites.noLibrary": "Bez biblioteki",
  "home.favorites.emptyLibrary": "Pusta biblioteka",
  "home.favorites.emptyLibraryHint": "Przenoś tu elementy sercem przy każdym ulubionym.",
  "home.favorites.librariesLoadFailed":
    "Nie udało się wczytać bibliotek tej zakładki ({error}). Ulubione nadal są widoczne; tworzenie i przenoszenie może się nie udać, dopóki API nie odpowie.",
  "home.favorites.retry": "Spróbuj ponownie",
  "home.favorites.noLibrariesReturned":
    "Nie zwrócono żadnej biblioteki dla tej zakładki. Utwórz jedną w menu „Biblioteki”, aby uporządkować te ulubione.",
  "home.favorites.newLibrary": "Nowa biblioteka",
  "home.favorites.libraryName": "Nazwa biblioteki",
  "home.favorites.libraryNamePlaceholder": "Np.: Prawdziwe ulubione",
  "home.favorites.libraryCreated": "Utworzono bibliotekę „{name}”.",
  "home.favorites.libraryCreateFailed": "Nie udało się utworzyć biblioteki: {error}",
  "home.favorites.renameLibrary": "Zmień nazwę biblioteki",
  "home.favorites.newName": "Nowa nazwa",
  "home.favorites.rename": "Zmień nazwę",
  "home.favorites.libraryRenamed": "Zmieniono nazwę biblioteki na „{name}”.",
  "home.favorites.libraryRenameFailed": "Nie udało się zmienić nazwy biblioteki: {error}",
  "home.favorites.deleteLibrary": "Usuń bibliotekę",
  "home.favorites.deleteLibraryConfirm":
    "Usunąć bibliotekę „{name}”? Jej elementy mogą wrócić do domyślnej biblioteki.",
  "home.favorites.libraryDeleted": "Usunięto bibliotekę „{name}”.",
  "home.favorites.libraryDeleteFailed": "Nie udało się usunąć biblioteki: {error}",
};
export default dict;
