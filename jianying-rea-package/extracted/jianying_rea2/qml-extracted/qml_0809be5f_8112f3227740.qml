import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview
import FeedFlow
import MaterialPanel
import PersonalPage
import VipBiz

Item{
    id: root
    property BaseMaterialItem viewModel: null
    property string dynamicCover: viewModel ? viewModel.dynamicCover : ""
    property string cover: viewModel ? viewModel.dynamicCover : ""
    property bool isCoverLoading: viewModel ? viewModel.isCoverLoading : false
    property bool isFavorited: viewModel ? viewModel.favorite : false
    property bool isVip: viewModel ? viewModel.isVip : false
    property bool isLimitFree: viewModel ? viewModel.isLimitFree : false
    width: 86
    height: 86
    
    PersonalPanelComponents.AnimatedCover {
        id: coverItem
        width: 86
        height: 86
        color: "#242424"
        coverUrl: dynamicCover
        coverIsLoading: false
        autoPlay: true

        onImageStatusReady: {
            coverUrl = Qt.binding(function(){
                if (!isGif) return root.cover
                return root.dynamicCover
            })
        }

        MaterialDetailComponents.FavBtn {
            bFavorited: isFavorited
            visible: isFavorited || coverItem.hovered && viewModel.isOnline
            width: 18
            height: 18
            anchors{
                right: morebtn.visible ? morebtn.left : parent.right
                bottom: parent.bottom
                rightMargin: 4
                bottomMargin: 4
            }
            onFavBtnClicked:{
                viewModel?.favoriteEffect(!isFavorited)
            }
        }

        QUIButton {
            id: morebtn
            iconWidth: 18
            iconHeight: 18
            visible: viewModel ? (viewModel.hasMoreBtn && viewModel.isMultiLangSubItem && coverItem.hovered) : false
            defaultColor: LVColor.Clear
            activedMaskColor: LVColor.Clear
            hoverEnabled: false
            anchors{
                right: parent.right
                bottom: parent.bottom
                rightMargin: 5
                bottomMargin: 4
            }
            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: LVColor.Black4
            }

            Image {
                id: morePic
                source: "qrc:/HomeScene/resources/more_btn.svg"
                sourceSize: Qt.size(width, height)
                fillMode: Image.Pad
                anchors.fill: parent
            }
            onClicked: {
                moreMenu.popup(morebtn.x, morebtn.y + morebtn.height)
            }
        }

        LVMenu {
            id: moreMenu
            delegate: LVCheckableMenuItem {
                checkIcon: "qrc:/GeneralBiz/personal_page/Resources/delete_item.svg"
                menuItemHeight: 32
                textFont: LVFont.ButtonSemibold11
            }

            Action {
                text: i18n.tr("delete_pc")
                onTriggered: {
                    if (!viewModel) return
                    viewModel.deleteEffect(root.Window.window)
                }
            }
        }
    }

    VipIcon {
        id: vipIcon
        isLimitFree: root.isLimitFree
        isVip: root.isVip
            active: isVip || isLimitFree
        anchors{
            left: parent.left
            top: parent.top
            leftMargin: 4
            topMargin: 4
        }
    }
}
