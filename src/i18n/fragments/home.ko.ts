// Fragmento home — ko. Chaves prefixadas com "home.".
// Dashboard, 친구, 소식, 즐겨찾기를 다룹니다.
const dict: Record<string, string> = {
  // 이 그룹 페이지 공통
  "home.common.refresh": "새로고침",
  "home.common.refreshAll": "모두 새로고침",
  "home.common.seeAll": "모두 보기",
  "home.common.seeAllFeminine": "모두 보기",
  "home.common.friends": "친구",
  "home.common.news": "소식",
  "home.common.noNews": "소식이 없습니다",
  "home.common.newsEmptyHint": "VRChat이 새 소식을 게시하면 여기에 표시됩니다.",
  "home.common.openItem": "열기: {title}",
  "home.common.tryOtherName": "다른 이름으로 시도해 보세요.",
  "home.common.save": "저장",
  "home.common.enter": "참여",
  "home.common.byAuthor": "{name} 제작",

  // Dashboard — 헤더와 프로필
  "home.dashboard.title": "홈",
  "home.dashboard.subtitle": "계정 요약, 온라인 친구, 프로젝트.",
  "home.dashboard.openVrchat": "VRChat 열기",
  "home.dashboard.openingVrchat": "VRChat 여는 중…",
  "home.dashboard.friendsOnlineStat_one": "명의 친구 온라인",
  "home.dashboard.friendsOnlineStat_other": "명의 친구 온라인",
  "home.dashboard.playingAndWeb": "· {playing}명 플레이 중 · {web}명 웹",
  "home.dashboard.avatarsStat_one": "아바타",
  "home.dashboard.avatarsStat_other": "아바타",
  "home.dashboard.worldsStat_one": "월드",
  "home.dashboard.worldsStat_other": "월드",
  "home.dashboard.favoritesStat_one": "즐겨찾기",
  "home.dashboard.favoritesStat_other": "즐겨찾기",
  "home.dashboard.projectsStat_one": "프로젝트",
  "home.dashboard.projectsStat_other": "프로젝트",
  "home.dashboard.seeMyProfile": "내 프로필 보기",
  "home.dashboard.currentAvatar": "현재 아바타: {name}",

  // Dashboard — 온라인 친구
  "home.dashboard.friendsOnlineTitle": "온라인 친구",
  "home.dashboard.friendsOnlineCount": "({count}명 · {playing}명 플레이 중 · {web}명 웹)",
  "home.dashboard.noFriendsOnline": "지금 온라인인 친구가 없습니다",
  "home.dashboard.noFriendsOnlineHint":
    "누군가 접속하면 랭크 프레임과 머무는 월드와 함께 여기에 표시됩니다.",
  "home.dashboard.seeProfileOf": "{name}의 프로필 보기",

  // Dashboard — 소식
  "home.dashboard.newsSourcesFailed": "이번에는 소식 소스가 응답하지 않았습니다.",

  // Dashboard — 고정된 월드
  "home.dashboard.pinnedWorldsTitle": "고정된 월드",
  "home.dashboard.seeWorlds": "월드 보기",
  "home.dashboard.noPinnedWorlds": "고정된 월드가 없습니다",
  "home.dashboard.noPinnedWorldsHint":
    "월드 페이지의 고정 버튼(또는 카드의 핀)으로 최대 4개의 월드를 고정하면 여기서 바로 참여할 수 있습니다.",
  "home.dashboard.worldUnavailable": "월드를 사용할 수 없습니다",
  "home.dashboard.worldLoadFailed": "이 월드를 불러올 수 없습니다.",
  "home.dashboard.unpinWorld": "{name} 고정 해제",
  "home.dashboard.seeWorldNamed": "{name} 보기",
  "home.dashboard.seeWorld": "월드 보기",
  "home.dashboard.openingWorld": "VRChat에서 월드 여는 중…",
  "home.dashboard.unpinFromHome": "홈 화면에서 고정 해제",

  // Dashboard — 아바타, 월드, 프로젝트
  "home.dashboard.myAvatars": "내 아바타",
  "home.dashboard.noAvatars": "아바타 없음",
  "home.dashboard.myWorlds": "내 월드",
  "home.dashboard.noWorlds": "월드 없음",
  "home.dashboard.alcomProjects": "ALCOM 프로젝트",
  "home.dashboard.openAlcom": "ALCOM 열기",
  "home.dashboard.noProjects": "프로젝트를 찾을 수 없습니다",
  "home.dashboard.noProjectsHint": "설정 → ALCOM에서 프로젝트 폴더를 설정하세요.",
  "home.dashboard.projectMeta_one": "Unity {version} · 패키지 {count}개",
  "home.dashboard.projectMeta_other": "Unity {version} · 패키지 {count}개",
  "home.dashboard.projectModified": "{date}에 수정됨",

  // Dashboard — 사용자 상태
  "home.dashboard.statusActive": "활동 중",
  "home.dashboard.statusJoinMe": "참여 가능",
  "home.dashboard.statusAskMe": "먼저 물어보세요",
  "home.dashboard.statusBusy": "방해 금지",
  "home.dashboard.statusOffline": "오프라인",
  "home.dashboard.statusUpdated": "상태를 업데이트했습니다.",
  "home.dashboard.statusUpdateFailed": "상태를 업데이트할 수 없습니다: {error}",
  "home.dashboard.changeMyStatus": "내 상태 변경",
  "home.dashboard.statusMessage": "상태 메시지",
  "home.dashboard.statusMessagePlaceholder": "예: Unity 중, 곧 돌아옴",

  // Dashboard — 새로고침 표시
  "home.dashboard.refreshing": "새로고침 중…",
  "home.dashboard.refreshesEvery30s": "30초마다 새로고침",
  "home.dashboard.updatedRelative": "{relative}에 업데이트됨",

  // 친구
  "home.friends.summary":
    "{playing}명 플레이 중 · {web}명 웹에서 온라인 · {offline}명 오프라인. 누군가를 클릭하면 전체 프로필을 볼 수 있습니다.",
  "home.friends.myFriends": "내 친구",
  "home.friends.searchPeople": "사용자 검색",
  "home.friends.filterPlaceholder": "친구 필터링…",
  "home.friends.filterAll": "전체 ({count})",
  "home.friends.nobodyHere": "여기에는 아무도 없습니다",
  "home.friends.noFriendMatchesFilter": "필터와 일치하는 친구가 없습니다.",
  "home.friends.searchPlaceholder": "VRChat에서 사용자 검색…",
  "home.friends.search": "검색",
  "home.friends.searchAnyone": "누구든 검색",
  "home.friends.searchAnyoneHint": "이름으로 사용자를 찾아 전체 프로필을 여세요.",
  "home.friends.nobodyFound": "찾은 사용자가 없습니다",
  "home.friends.requestSent": "요청 전송됨",
  "home.friends.add": "추가",
  "home.friends.friendBadge": "친구",
  "home.friends.youBadge": "나",
  "home.friends.requestSentToast": "{name}에게 친구 요청을 보냈습니다.",

  // 소식
  "home.news.subtitle": "VRChat 소식과 서버 상태를 한곳에서.",
  "home.news.serversOperational": "VRChat 서버 정상 작동 중",
  "home.news.serverStatus": "서버 상태",
  "home.news.serverStatusUnavailable": "서버 상태를 사용할 수 없습니다",
  "home.news.componentsWithProblem_one": "지금 구성 요소 {count}개에 문제가 있습니다.",
  "home.news.componentsWithProblem_other": "지금 구성 요소 {count}개에 문제가 있습니다.",
  "home.news.noIncidents": "보고된 장애가 없습니다.",
  "home.news.statusCheckFailed": "지금 상태를 확인할 수 없습니다.",
  "home.news.sourcesFailedRetry":
    "이번에는 소식 소스가 응답하지 않았습니다. 새로고침해 보세요.",
  "home.news.readOnSite": "사이트에서 읽기",
  "home.news.someSourcesFailed": "일부 소스가 실패했습니다:",

  // 즐겨찾기 — 일반
  "home.favorites.title": "즐겨찾기",
  "home.favorites.summary_one":
    "총 즐겨찾기 {count}개, VRChat 라이브러리별로 정리되어 있습니다.",
  "home.favorites.summary_other":
    "총 즐겨찾기 {count}개, VRChat 라이브러리별로 정리되어 있습니다.",
  "home.favorites.tabAvatars": "아바타 ({count})",
  "home.favorites.tabWorlds": "월드 ({count})",
  "home.favorites.tabFriends": "친구 ({count})",
  "home.favorites.filterPlaceholder": "즐겨찾기 필터링…",
  "home.favorites.favoriteAvatars": "즐겨찾는 아바타",
  "home.favorites.favoriteWorlds": "즐겨찾는 월드",
  "home.favorites.favoriteFriends": "즐겨찾는 친구",
  "home.favorites.groupNumber": "그룹 {count}",
  "home.favorites.noFavoriteAvatars": "즐겨찾는 아바타가 없습니다",
  "home.favorites.noFavoriteWorlds": "즐겨찾는 월드가 없습니다",
  "home.favorites.noFavoriteFriends": "즐겨찾는 친구가 없습니다",
  "home.favorites.emptyHint":
    "VRChat이나 이 패널에서 항목을 즐겨찾기에 추가하면 이 영역에 표시됩니다.",
  "home.favorites.nothingMatchesFilter": "필터와 일치하는 항목이 없습니다",

  // 즐겨찾기 — 라이브러리
  "home.favorites.libraries": "라이브러리",
  "home.favorites.createLibrary": "라이브러리 만들기",
  "home.favorites.renameLibraryEllipsis": "라이브러리 이름 바꾸기…",
  "home.favorites.deleteLibraryEllipsis": "라이브러리 삭제…",
  "home.favorites.noLibrariesInTab": "이 탭에는 아직 라이브러리가 없습니다.",
  "home.favorites.renameWhichLibrary": "어떤 라이브러리의 이름을 바꿀까요?",
  "home.favorites.deleteWhichLibrary": "어떤 라이브러리를 삭제할까요?",
  "home.favorites.back": "← 뒤로",
  "home.favorites.allLibraries": "전체",
  "home.favorites.noLibrary": "라이브러리 없음",
  "home.favorites.emptyLibrary": "빈 라이브러리",
  "home.favorites.emptyLibraryHint": "각 즐겨찾기의 하트로 항목을 여기로 이동하세요.",
  "home.favorites.librariesLoadFailed":
    "이 탭의 라이브러리를 불러올 수 없습니다({error}). 즐겨찾기는 계속 표시되지만 API가 응답할 때까지 만들기/이동이 실패할 수 있습니다.",
  "home.favorites.retry": "다시 시도",
  "home.favorites.noLibrariesReturned":
    "이 탭에 반환된 라이브러리가 없습니다. “라이브러리” 메뉴에서 만들어 이 즐겨찾기를 정리하세요.",
  "home.favorites.newLibrary": "새 라이브러리",
  "home.favorites.libraryName": "라이브러리 이름",
  "home.favorites.libraryNamePlaceholder": "예: 진짜 즐겨찾기",
  "home.favorites.libraryCreated": "“{name}” 라이브러리를 만들었습니다.",
  "home.favorites.libraryCreateFailed": "라이브러리를 만들 수 없습니다: {error}",
  "home.favorites.renameLibrary": "라이브러리 이름 바꾸기",
  "home.favorites.newName": "새 이름",
  "home.favorites.rename": "이름 바꾸기",
  "home.favorites.libraryRenamed": "라이브러리 이름을 “{name}”(으)로 바꿨습니다.",
  "home.favorites.libraryRenameFailed": "라이브러리 이름을 바꿀 수 없습니다: {error}",
  "home.favorites.deleteLibrary": "라이브러리 삭제",
  "home.favorites.deleteLibraryConfirm":
    "“{name}” 라이브러리를 삭제할까요? 그 안의 항목은 기본 라이브러리로 돌아갈 수 있습니다.",
  "home.favorites.libraryDeleted": "“{name}” 라이브러리를 삭제했습니다.",
  "home.favorites.libraryDeleteFailed": "라이브러리를 삭제할 수 없습니다: {error}",
};
export default dict;
