// Fragmento home — ja. Chaves prefixadas com "home.".
// Dashboard、フレンド、ニュース、お気に入りをカバー。
const dict: Record<string, string> = {
  // このグループのページ共通
  "home.common.refresh": "更新",
  "home.common.refreshAll": "すべて更新",
  "home.common.seeAll": "すべて見る",
  "home.common.seeAllFeminine": "すべて見る",
  "home.common.friends": "フレンド",
  "home.common.news": "ニュース",
  "home.common.noNews": "ニュースはありません",
  "home.common.newsEmptyHint": "VRChat が新着情報を公開すると、ここに表示されます。",
  "home.common.openItem": "開く: {title}",
  "home.common.tryOtherName": "別の名前で試してください。",
  "home.common.save": "保存",
  "home.common.enter": "参加",
  "home.common.byAuthor": "{name} 作",

  // Dashboard — ヘッダーとプロフィール
  "home.dashboard.title": "ホーム",
  "home.dashboard.subtitle": "アカウントの概要、オンラインのフレンド、プロジェクト。",
  "home.dashboard.openVrchat": "VRChat を開く",
  "home.dashboard.openingVrchat": "VRChat を開いています…",
  "home.dashboard.friendsOnlineStat_one": "人のフレンドがオンライン",
  "home.dashboard.friendsOnlineStat_other": "人のフレンドがオンライン",
  "home.dashboard.playingAndWeb": "· {playing} 人プレイ中 · {web} 人 Web",
  "home.dashboard.avatarsStat_one": "アバター",
  "home.dashboard.avatarsStat_other": "アバター",
  "home.dashboard.worldsStat_one": "ワールド",
  "home.dashboard.worldsStat_other": "ワールド",
  "home.dashboard.favoritesStat_one": "お気に入り",
  "home.dashboard.favoritesStat_other": "お気に入り",
  "home.dashboard.projectsStat_one": "プロジェクト",
  "home.dashboard.projectsStat_other": "プロジェクト",
  "home.dashboard.seeMyProfile": "マイプロフィールを見る",
  "home.dashboard.currentAvatar": "現在のアバター: {name}",

  // Dashboard — オンラインのフレンド
  "home.dashboard.friendsOnlineTitle": "オンラインのフレンド",
  "home.dashboard.friendsOnlineCount": "({count} 人 · {playing} 人プレイ中 · {web} 人 Web)",
  "home.dashboard.noFriendsOnline": "今オンラインのフレンドはいません",
  "home.dashboard.noFriendsOnlineHint":
    "誰かがログインすると、ランクのフレームと滞在中のワールドと一緒にここに表示されます。",
  "home.dashboard.seeProfileOf": "{name} のプロフィールを見る",

  // Dashboard — ニュース
  "home.dashboard.newsSourcesFailed": "ニュースソースが今回は応答しませんでした。",

  // Dashboard — ピン留めワールド
  "home.dashboard.pinnedWorldsTitle": "ピン留めワールド",
  "home.dashboard.seeWorlds": "ワールドを見る",
  "home.dashboard.noPinnedWorlds": "ピン留めワールドはありません",
  "home.dashboard.noPinnedWorldsHint":
    "ワールドページのピン留めボタン (またはカードのピン) で最大4つのワールドをピン留めすると、ここからすぐ参加できます。",
  "home.dashboard.worldUnavailable": "ワールドを利用できません",
  "home.dashboard.worldLoadFailed": "このワールドを読み込めませんでした。",
  "home.dashboard.unpinWorld": "{name} のピン留めを解除",
  "home.dashboard.seeWorldNamed": "{name} を見る",
  "home.dashboard.seeWorld": "ワールドを見る",
  "home.dashboard.openingWorld": "VRChat でワールドを開いています…",
  "home.dashboard.unpinFromHome": "ホーム画面からピン留めを解除",

  // Dashboard — アバター、ワールド、プロジェクト
  "home.dashboard.myAvatars": "マイアバター",
  "home.dashboard.noAvatars": "アバターはありません",
  "home.dashboard.myWorlds": "マイワールド",
  "home.dashboard.noWorlds": "ワールドはありません",
  "home.dashboard.alcomProjects": "ALCOM プロジェクト",
  "home.dashboard.openAlcom": "ALCOM を開く",
  "home.dashboard.noProjects": "プロジェクトが見つかりません",
  "home.dashboard.noProjectsHint": "設定 → ALCOM でプロジェクトフォルダーを設定してください。",
  "home.dashboard.projectMeta_one": "Unity {version} · {count} パッケージ",
  "home.dashboard.projectMeta_other": "Unity {version} · {count} パッケージ",
  "home.dashboard.projectModified": "{date} に更新",

  // Dashboard — ユーザーステータス
  "home.dashboard.statusActive": "アクティブ",
  "home.dashboard.statusJoinMe": "参加OK",
  "home.dashboard.statusAskMe": "要確認",
  "home.dashboard.statusBusy": "取り込み中",
  "home.dashboard.statusOffline": "オフライン",
  "home.dashboard.statusUpdated": "ステータスを更新しました。",
  "home.dashboard.statusUpdateFailed": "ステータスを更新できませんでした: {error}",
  "home.dashboard.changeMyStatus": "マイステータスを変更",
  "home.dashboard.statusMessage": "ステータスメッセージ",
  "home.dashboard.statusMessagePlaceholder": "例: Unity 中、すぐ戻る",

  // Dashboard — 更新インジケーター
  "home.dashboard.refreshing": "更新中…",
  "home.dashboard.refreshesEvery30s": "30秒ごとに更新",
  "home.dashboard.updatedRelative": "{relative} に更新",

  // フレンド
  "home.friends.summary":
    "{playing} 人プレイ中 · {web} 人 Web でオンライン · {offline} 人オフライン。誰かをクリックすると完全なプロフィールが見られます。",
  "home.friends.myFriends": "マイフレンド",
  "home.friends.searchPeople": "ユーザーを検索",
  "home.friends.filterPlaceholder": "フレンドを絞り込む…",
  "home.friends.filterAll": "すべて ({count})",
  "home.friends.nobodyHere": "ここには誰もいません",
  "home.friends.noFriendMatchesFilter": "フィルターに一致するフレンドはいません。",
  "home.friends.searchPlaceholder": "VRChat でユーザーを検索…",
  "home.friends.search": "検索",
  "home.friends.searchAnyone": "誰でも検索",
  "home.friends.searchAnyoneHint": "名前でユーザーを見つけて、完全なプロフィールを開けます。",
  "home.friends.nobodyFound": "見つかりませんでした",
  "home.friends.requestSent": "申請送信済み",
  "home.friends.add": "追加",
  "home.friends.friendBadge": "フレンド",
  "home.friends.youBadge": "あなた",
  "home.friends.requestSentToast": "{name} にフレンド申請を送りました。",

  // ニュース
  "home.news.subtitle": "VRChat の新着情報とサーバーステータスをひとつの場所で。",
  "home.news.serversOperational": "VRChat サーバーは正常に稼働中",
  "home.news.serverStatus": "サーバーステータス",
  "home.news.serverStatusUnavailable": "サーバーステータスを利用できません",
  "home.news.componentsWithProblem_one": "現在 {count} 個のコンポーネントに問題が発生しています。",
  "home.news.componentsWithProblem_other": "現在 {count} 個のコンポーネントに問題が発生しています。",
  "home.news.noIncidents": "報告されたインシデントはありません。",
  "home.news.statusCheckFailed": "今はステータスを確認できませんでした。",
  "home.news.sourcesFailedRetry":
    "ニュースソースが今回は応答しませんでした。更新してみてください。",
  "home.news.readOnSite": "サイトで読む",
  "home.news.someSourcesFailed": "一部のソースが失敗しました:",

  // お気に入り — 全般
  "home.favorites.title": "お気に入り",
  "home.favorites.summary_one":
    "合計 {count} 件のお気に入り。VRChat のライブラリごとに整理されています。",
  "home.favorites.summary_other":
    "合計 {count} 件のお気に入り。VRChat のライブラリごとに整理されています。",
  "home.favorites.tabAvatars": "アバター ({count})",
  "home.favorites.tabWorlds": "ワールド ({count})",
  "home.favorites.tabFriends": "フレンド ({count})",
  "home.favorites.filterPlaceholder": "お気に入りを絞り込む…",
  "home.favorites.favoriteAvatars": "お気に入りアバター",
  "home.favorites.favoriteWorlds": "お気に入りワールド",
  "home.favorites.favoriteFriends": "お気に入りフレンド",
  "home.favorites.groupNumber": "グループ {count}",
  "home.favorites.noFavoriteAvatars": "お気に入りアバターはありません",
  "home.favorites.noFavoriteWorlds": "お気に入りワールドはありません",
  "home.favorites.noFavoriteFriends": "お気に入りフレンドはいません",
  "home.favorites.emptyHint":
    "VRChat またはこのパネルでアイテムをお気に入りに追加すると、このエリアに表示されます。",
  "home.favorites.nothingMatchesFilter": "フィルターに一致するものはありません",

  // お気に入り — ライブラリ
  "home.favorites.libraries": "ライブラリ",
  "home.favorites.createLibrary": "ライブラリを作成",
  "home.favorites.renameLibraryEllipsis": "ライブラリの名前を変更…",
  "home.favorites.deleteLibraryEllipsis": "ライブラリを削除…",
  "home.favorites.noLibrariesInTab": "このタブにはまだライブラリがありません。",
  "home.favorites.renameWhichLibrary": "どのライブラリの名前を変更しますか？",
  "home.favorites.deleteWhichLibrary": "どのライブラリを削除しますか？",
  "home.favorites.back": "← 戻る",
  "home.favorites.allLibraries": "すべて",
  "home.favorites.noLibrary": "ライブラリなし",
  "home.favorites.emptyLibrary": "空のライブラリ",
  "home.favorites.emptyLibraryHint": "各お気に入りのハートからアイテムをここへ移動してください。",
  "home.favorites.librariesLoadFailed":
    "このタブのライブラリを読み込めませんでした ({error})。お気に入りは引き続き表示されますが、API が応答するまで作成/移動が失敗する場合があります。",
  "home.favorites.retry": "もう一度試す",
  "home.favorites.noLibrariesReturned":
    "このタブにライブラリが返されませんでした。「ライブラリ」メニューで作成して、これらのお気に入りを整理してください。",
  "home.favorites.newLibrary": "新しいライブラリ",
  "home.favorites.libraryName": "ライブラリ名",
  "home.favorites.libraryNamePlaceholder": "例: 本当のお気に入り",
  "home.favorites.libraryCreated": "ライブラリ「{name}」を作成しました。",
  "home.favorites.libraryCreateFailed": "ライブラリを作成できませんでした: {error}",
  "home.favorites.renameLibrary": "ライブラリの名前を変更",
  "home.favorites.newName": "新しい名前",
  "home.favorites.rename": "名前を変更",
  "home.favorites.libraryRenamed": "ライブラリの名前を「{name}」に変更しました。",
  "home.favorites.libraryRenameFailed": "ライブラリの名前を変更できませんでした: {error}",
  "home.favorites.deleteLibrary": "ライブラリを削除",
  "home.favorites.deleteLibraryConfirm":
    "ライブラリ「{name}」を削除しますか？そのアイテムはデフォルトのライブラリに戻る場合があります。",
  "home.favorites.libraryDeleted": "ライブラリ「{name}」を削除しました。",
  "home.favorites.libraryDeleteFailed": "ライブラリを削除できませんでした: {error}",
};
export default dict;
