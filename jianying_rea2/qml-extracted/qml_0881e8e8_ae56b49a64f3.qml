o// ReferStylePage.qml
// Style asset sub-page with search
import QtQuick
import GeneralBiz
import MaterialPanel
import GeneralBizUI
import FusionUI

Item {
    id: root
    property StyleAssetPageViewModel viewModel: null

    signal itemSelected(string itemId)

    // Collection panel
    LVCommonCollectionPanel {
        id: stylePanel
        panelControl: root.viewModel?.getCollectionControl()
        preLinkText: i18n.tr("pc_stickers_no_data")
        defaultNoDataIconPath: "qrc:/MaterialPanel/resource/Base/collection_empty_icon.svg"
        itemHeight: 68
        itemWidth: 68
        itemSpacing: 8
        backgroundColor: LVColor.Clear
        needShowSectionHeader: false
        anchors {
            top: parent.top
            left: parent.left
            right: parent.right
            bottom: parent.bottom
            topMargin: 4
        }
    }

    Connections {
        target: root.viewModel
        onItemSelected: (itemId) => {
            root.itemSelected(itemId)
        }
    }

    Component.onCompleted: {
        root.viewModel.fetchAssets();
    }
}
