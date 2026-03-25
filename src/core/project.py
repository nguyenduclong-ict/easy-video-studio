import json
from src.core.element import Element
from typing import List, Dict, Any

def save_project(path: str, data: Dict[str, Any]):
    """
    Lưu dữ liệu project ra file JSON. 
    Kiểm tra kiểu dữ liệu với Pydantic (thông qua validation Element).
    """
    try:
        # Validate elements (chỉ cần đảm bảo đúng type, ko bắt lỗi throw crash frontend)
        elements_data = data.get("elements", [])
        validated_elements = []
        for el in elements_data:
            el_obj = Element(**el)
            # Pydantic validates and coerces values correctly
            validated_elements.append(el_obj.model_dump(exclude_none=True))
            
        final_data = {
            **data,
            "elements": validated_elements
        }
            
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(final_data, f, ensure_ascii=False, indent=2)
            
        return {"success": True, "path": path}
    except Exception as e:
        return {"success": False, "error": str(e)}

def load_project(path: str):
    """
    Tải và trả về dữ liệu project từ file JSON.
    """
    try:
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        # Optional validation for parsed project
        elements_data = data.get("elements", [])
        validated_elements = []
        for el in elements_data:
            el_obj = Element(**el)
            validated_elements.append(el_obj.model_dump(exclude_none=True))
            
        data["elements"] = validated_elements
            
        return {"success": True, "data": data}
    except Exception as e:
        return {"success": False, "error": str(e)}
