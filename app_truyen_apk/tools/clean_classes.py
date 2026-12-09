import sys, os, struct

def clean_class_file(file_path):
    try:
        with open(file_path, 'rb') as f:
            data = f.read()

        magic, minor, major = struct.unpack('>IHH', data[:8])
        if magic != 0xCAFEBABE:
            return
        offset = 8
        cp_count, = struct.unpack('>H', data[offset:offset+2])
        offset += 2

        cp_strings = {}
        i = 1
        while i < cp_count:
            tag = data[offset]
            offset += 1
            if tag == 1: # Utf8
                length, = struct.unpack('>H', data[offset:offset+2])
                offset += 2
                val = data[offset:offset+length].decode('utf-8', errors='ignore')
                cp_strings[i] = val
                offset += length
            elif tag in (3, 4):
                offset += 4
            elif tag in (5, 6):
                offset += 8
                i += 1
            elif tag in (7, 8, 16, 19, 20):
                offset += 2
            elif tag in (9, 10, 11, 12, 18):
                offset += 4
            elif tag == 15:
                offset += 3
            else:
                return
            i += 1

        param_indices = {k for k, v in cp_strings.items() if v == 'MethodParameters'}
        if not param_indices:
            return

        out = bytearray(data[:offset])
        out += data[offset:offset+6]
        offset += 6

        iface_count, = struct.unpack('>H', data[offset:offset+2])
        out += data[offset:offset+2+2*iface_count]
        offset += 2 + 2*iface_count

        def process_attributes(cur_offset):
            attr_count, = struct.unpack('>H', data[cur_offset:cur_offset+2])
            cur_offset += 2
            kept_attrs = bytearray()
            kept_count = 0
            for _ in range(attr_count):
                name_idx, length = struct.unpack('>HI', data[cur_offset:cur_offset+6])
                total = 6 + length
                if name_idx not in param_indices:
                    kept_attrs += data[cur_offset:cur_offset+total]
                    kept_count += 1
                cur_offset += total
            return struct.pack('>H', kept_count) + kept_attrs, cur_offset

        # fields
        field_count, = struct.unpack('>H', data[offset:offset+2])
        out += data[offset:offset+2]
        offset += 2
        for _ in range(field_count):
            out += data[offset:offset+6]
            offset += 6
            attrs_blob, offset = process_attributes(offset)
            out += attrs_blob

        # methods
        method_count, = struct.unpack('>H', data[offset:offset+2])
        out += data[offset:offset+2]
        offset += 2
        for _ in range(method_count):
            out += data[offset:offset+6]
            offset += 6
            attrs_blob, offset = process_attributes(offset)
            out += attrs_blob

        # class attributes
        attrs_blob, offset = process_attributes(offset)
        out += attrs_blob

        with open(file_path, 'wb') as f:
            f.write(out)
    except Exception as e:
        pass

def clean_dir(target_dir):
    for root, _, files in os.walk(target_dir):
        for file in files:
            if file.endswith('.class'):
                clean_class_file(os.path.join(root, file))

if __name__ == '__main__':
    target = sys.argv[1] if len(sys.argv) > 1 else 'bin/classes'
    clean_dir(target)
    print(f"Cleaned MethodParameters from classes in {target}")
