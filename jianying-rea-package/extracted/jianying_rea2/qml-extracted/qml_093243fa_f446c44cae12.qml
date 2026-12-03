Ximport QtQuick
import VECreator
import FusionUI
import HomeScene

HomePageCommonButton {
    property HomePageLocalDraftViewModel viewModel: null
    property bool enableRecycleBin: viewModel?.enableRecycleBin() ?? true
    property string colorModeSvgProvider: "image://modecolor/"
    property bool useNewIcon: true
    width: useNewIcon ? contentRowImplicitWidth + 2 : contentRowImplicitWidth + 2 * 8
    property bool enableDraftFolder: HomePageViewModel.enableDraftFolder
    iconUrl: {
        if (HomePageViewModel.homepageNewCreateAreaUIEnable) {
            if (enableDraftFolder) {
                return "qrc:/HomeScene/resources/new_recycle.svg"
            } else {
                return "qrc:/HomeScene/resources/recycle_bin_icon_new.svg"
            }
        } else {
            if (useNewIcon) {
                return "qrc:/HomeScene/resources/recycle_bin.svg"
            }
            return colorModeSvgProvider + "qrc:/HomeScene/resources/recycle_bin_icon.svg"
        }
    }
    text: useNewIcon ? "" : i18n.tr("pc_trash_bin")
    onClicked: {
        console.log("click recycle bin button")
        viewModel.openRecycleBinWindow()
        recycleHint.visible = false
    }
    Rectangle {
        id: recycleHint
        visible: HomePageViewModel.showGoToTrashToast
        anchors {
            left: parent.right
            leftMargin: -width * 0.5
            bottom: parent.top
            bottomMargin: -width * 0.5
        }
        color: LVColor.Brand_Primary_Default
        width: 8
        height: 8
        radius: width * 0.5
    }
}
