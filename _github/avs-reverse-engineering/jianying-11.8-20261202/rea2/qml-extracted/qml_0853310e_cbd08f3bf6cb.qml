'import QtQuick
import QtQuick.Layouts
import QtQuick.Shapes
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import Material

RowLayout {
    id:root
    anchors {
        left: parent.left
        top: parent.top
        bottom: parent.bottom
    }
    spacing: 8

    signal clickedImportFromPhoto()
    signal clickedImportFromFile()

    LocalMediaIosImportButton {
        id: importPhoto
        imageSrc: "qrc:/MaterialPanel/resource/Media/import_photo.png"
        title: i18n.tr("pc_ipad_import_from_photos")

        Layout.fillWidth: true
        Layout.fillHeight: true
        onClickedButton:{
            root.clickedImportFromPhoto()
        }
    }

    LocalMediaIosImportButton {
        id: importFile
        imageSrc: "qrc:/MaterialPanel/resource/Media/import_file.png"
        title: i18n.tr("pc_ipad_import_from_files")

        Layout.fillWidth: true
        Layout.fillHeight: true
        onClickedButton:{
            root.clickedImportFromFile()
        }
    }
}
