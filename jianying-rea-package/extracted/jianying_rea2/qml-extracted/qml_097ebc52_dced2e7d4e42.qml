
import QtQuick
import Qt5Compat.GraphicalEffects

import FusionUI
import GeneralBiz
import GeneralBizUI
import HomeScene
import VECreator
import MarketingVideo
Item {
    id: root
    property MarketingVideoResultListItemModel viewModel: null // MarketingVideoResultListItemModel{}

    property var initData: null // : webItem.initData

    Rectangle {
        id: webviewContainer
        anchors.fill: parent
        color: LVColor.Clear
        clip: true
        radius: 8

        LynxWebViewItem {
            id: webItem
            sourceUrl: "ad_video_page" // "ad_video_page" // viewModel.sourceUrl 
            initData: root.initData
            anchors.fill: parent
            visible: root.visible

            Component.onCompleted: {
                // viewModel.setWebViewItem(webItem)
                console.info("MarketingVideoResultListItem onCompleted")
                if (parent) {
                    webItem.reload()
                }
            }
        }
    }
}
